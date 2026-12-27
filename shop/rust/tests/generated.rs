//! The rules from docs/bugs.md, checked with random values and random timing, using `proptest`.
#![cfg(not(loom))]

use proptest::collection::vec;
use proptest::prelude::*;
use shop::bank::{Answer, SimulatedBank, Step};
use shop::shop::{Cart, Line, Shop, Status, ships_free, split_refund, subtotal, total};
use std::collections::HashMap;

const ONE: Line = Line { product: 1, quantity: 1, cents: 2_500 };

fn answer() -> impl Strategy<Value = Answer> {
    prop_oneof![Just(Answer::Accept), Just(Answer::Refuse), Just(Answer::LoseRequest), Just(Answer::LoseAnswer)]
}

fn step() -> impl Strategy<Value = Step> {
    (0..5_u64, answer()).prop_map(|(delay_ms, answer)| Step { delay_ms, answer })
}

fn lines() -> impl Strategy<Value = Vec<Line>> {
    vec((1..=5_u64, 0..=50_000_u64), 0..5).prop_map(|items| {
        let line = |(product, (quantity, cents))| Line { product, quantity, cents };
        (0..).zip(items).map(line).collect()
    })
}

fn sold(shop: &Shop, bank: &SimulatedBank, order: u64) -> u64 {
    u64::from(shop.buy(bank, order, Cart { lines: vec![ONE] }, 0).is_ok())
}

proptest! {
    #![proptest_config(ProptestConfig { cases: 200, failure_persistence: None, ..ProptestConfig::default() })]

    #[test]
    fn an_item_is_never_sold_more_often_than_it_was_in_stock(stock in 1..=2_u64, delays in vec(0..5_u64, 3)) {
        let steps = delays.into_iter().map(|delay_ms| Step { delay_ms, answer: Answer::Accept }).collect();
        let (shop, bank) = (Shop::new(HashMap::from([(1, stock)])), SimulatedBank::new(steps));
        let total: u64 = std::thread::scope(|s| {
            let (shop, bank) = (&shop, &bank);
            let customers: Vec<_> = (1..=3).map(|order| s.spawn(move || sold(shop, bank, order))).collect();
            customers.into_iter().map(|c| c.join().unwrap()).sum()
        });
        prop_assert!(total <= stock);
    }

    #[test]
    fn an_order_is_never_charged_more_than_once(steps in vec(step(), 3)) {
        let (shop, bank) = (Shop::new(HashMap::from([(1, 1)])), SimulatedBank::new(steps));
        sold(&shop, &bank, 7);
        prop_assert!(bank.charge_count(7) <= 1);
    }

    #[test]
    fn a_total_is_between_zero_and_the_full_price(lines in lines(), discount in 0..=100_000_u64) {
        prop_assert!(total(&lines, discount) <= subtotal(&lines));
    }

    #[test]
    fn the_parts_of_a_refund_add_up_to_the_refund(cents in 0..=100_000_u64, parts in 1..=6_u64) {
        prop_assert_eq!(split_refund(cents, parts).iter().sum::<u64>(), cents);
    }

    #[test]
    fn a_refund_is_recorded_only_if_the_money_went_back(refund in step()) {
        let accept = Step { delay_ms: 0, answer: Answer::Accept };
        let (shop, bank) = (Shop::new(HashMap::from([(1, 1)])), SimulatedBank::new(vec![accept, refund]));
        sold(&shop, &bank, 7);
        let _ = shop.refund(&bank, 7);
        prop_assert_eq!(shop.status(7) == Ok(Status::Refunded), bank.refunded(7) == ONE.cents);
    }

    #[test]
    fn every_payment_session_is_closed(steps in vec(step(), 3)) {
        let (shop, bank) = (Shop::new(HashMap::from([(1, 1)])), SimulatedBank::new(steps));
        sold(&shop, &bank, 7);
        prop_assert_eq!(bank.open_sessions(), 0);
    }

    #[test]
    fn shipping_is_free_from_200_reais(cents in 0..=100_000_u64) {
        prop_assert_eq!(ships_free(cents), cents >= 20_000);
    }
}
