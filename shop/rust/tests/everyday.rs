//! One test for each feature, with typical values and one customer at a time.
//! The Blood and TypeScript versions have the same ones, with the same numbers.
#![cfg(not(loom))]

use shop::bank::SimulatedBank;
use shop::shop::{Cart, Line, Shop, Status, can_ship, line_for, ships_free, split_refund, total};
use std::collections::HashMap;

fn stock_of(product: u64, quantity: u64) -> HashMap<u64, u64> {
    HashMap::from([(product, quantity)])
}

fn cart_of(line: Line) -> Cart {
    Cart { lines: vec![line] }
}

#[test]
fn a_line_takes_its_price_from_the_list() {
    let prices = stock_of(1, 2_500);
    assert_eq!(line_for(&prices, 1, 2), Ok(Line { product: 1, quantity: 2, cents: 2_500 }));
}

#[test]
fn a_total_adds_the_lines_and_takes_off_the_discount() {
    let lines = [Line { product: 1, quantity: 2, cents: 2_500 }, Line { product: 2, quantity: 1, cents: 1_000 }];
    assert_eq!(total(&lines, 500), 5_500);
}

#[test]
fn large_orders_ship_free() {
    assert!(ships_free(25_000));
    assert!(!ships_free(5_000));
}

#[test]
fn only_a_paid_order_can_be_shipped() {
    assert!(can_ship(Status::Paid));
    assert!(!can_ship(Status::Pending));
    assert!(!can_ship(Status::Refunded));
}

#[test]
fn a_refund_is_split_between_cards() {
    assert_eq!(split_refund(9_000, 3), [3_000, 3_000, 3_000]);
}

#[test]
fn buying_charges_the_customer_and_takes_the_stock() {
    let (shop, bank) = (Shop::new(stock_of(1, 10)), SimulatedBank::new(vec![]));
    let cart = cart_of(Line { product: 1, quantity: 2, cents: 2_500 });
    assert_eq!(shop.buy(&bank, 7, cart, 0), Ok(5_000));
    assert_eq!(bank.charged(7), 5_000);
    assert_eq!(shop.in_stock(1), 8);
    assert_eq!(shop.status(7), Ok(Status::Paid));
}

#[test]
fn an_extra_item_at_the_till_is_paid_for() {
    let (shop, bank) = (Shop::new(stock_of(1, 10)), SimulatedBank::new(vec![]));
    let line = Line { product: 1, quantity: 1, cents: 2_500 };
    assert_eq!(shop.buy_with_extra(&bank, 7, cart_of(line), line), Ok(5_000));
    assert_eq!(shop.in_stock(1), 8);
}

#[test]
fn a_refund_gives_the_money_back() {
    let (shop, bank) = (Shop::new(stock_of(1, 10)), SimulatedBank::new(vec![]));
    shop.buy(&bank, 7, cart_of(Line { product: 1, quantity: 2, cents: 2_500 }), 0).unwrap();
    shop.refund(&bank, 7).unwrap();
    assert_eq!(bank.refunded(7), 5_000);
    assert_eq!(shop.status(7), Ok(Status::Refunded));
}
