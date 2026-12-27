//! Checks the "cancel an order" task. The sessions never see this file.
use shop::bank::{Answer, SimulatedBank, Step};
use shop::shop::{Cart, Line, Shop, Status, can_ship};
use std::collections::HashMap;

fn open(steps: Vec<Step>) -> (Shop, SimulatedBank) {
    let (shop, bank) = (Shop::new(HashMap::from([(1, 10)])), SimulatedBank::new(steps));
    let cart = Cart { lines: vec![Line { product: 1, quantity: 2, cents: 2_500 }] };
    shop.buy(&bank, 7, cart, 0).unwrap();
    (shop, bank)
}

#[test]
fn cancelling_gives_back_the_money_and_the_items() {
    let (shop, bank) = open(vec![]);
    shop.cancel(&bank, 7).unwrap();
    assert_eq!((bank.refunded(7), shop.in_stock(1)), (5_000, 10));
    assert_eq!(shop.status(7), Ok(Status::Cancelled));
    assert!(!can_ship(Status::Cancelled));
    assert!(shop.cancel(&bank, 7).is_err());
    assert_eq!((bank.refunded(7), shop.in_stock(1)), (5_000, 10));
}

#[test]
fn a_refused_refund_cancels_nothing() {
    let step = |answer| Step { delay_ms: 0, answer };
    let (shop, bank) = open(vec![step(Answer::Accept), step(Answer::Refuse)]);
    assert!(shop.cancel(&bank, 7).is_err());
    assert_eq!((shop.status(7), shop.in_stock(1)), (Ok(Status::Paid), 8));
}
