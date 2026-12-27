//! Tries the orders in which two customers can reach the shop, with up to two interruptions, using `loom`.
//! Run with `RUSTFLAGS="--cfg loom" cargo test --test every_order --release`.
#![cfg(loom)]

use loom::sync::Arc;
use shop::bank::SimulatedBank;
use shop::shop::{Cart, Line, Shop};
use std::collections::HashMap;

const ONE: Line = Line { product: 1, quantity: 1, cents: 2_500 };

#[test]
fn an_item_is_never_sold_more_often_than_it_was_in_stock() {
    let mut model = loom::model::Builder::new();
    model.preemption_bound = Some(2);
    model.check(|| {
        let shared = Arc::new((Shop::new(HashMap::from([(1, 1)])), SimulatedBank::new(vec![])));
        let other = shared.clone();
        let sold = |s: &(Shop, SimulatedBank), order| s.0.buy(&s.1, order, Cart { lines: vec![ONE] }, 0).is_ok();
        let customer = loom::thread::spawn(move || sold(&other, 1));
        let (a, b) = (sold(&shared, 2), customer.join().unwrap());
        assert!(!(a && b), "sold twice");
    });
}
