//! Plays out one incident and compares the shop's result with the bank's books.
//! Prints `right`, or `wrong`, the cents lost and what happened.

use shop::bank::{Answer, SimulatedBank, Step};
use shop::shop::{Cart, Line, Shop, Status, line_for, ships_free, split_refund, total};
use std::collections::HashMap;

const SHIRT: Line = Line { product: 1, quantity: 1, cents: 5_000 };

struct Outcome {
    ok: bool,
    lost: u64,
    what: String,
}

fn shop_with(quantity: u64) -> Shop {
    Shop::new(HashMap::from([(1, quantity)]))
}

fn bank_with(answers: &[Answer], delay_ms: u64) -> SimulatedBank {
    SimulatedBank::new(answers.iter().map(|&answer| Step { delay_ms, answer }).collect())
}

fn try_buy(shop: &Shop, bank: &SimulatedBank, order: u64) -> u64 {
    u64::from(shop.buy(bank, order, Cart { lines: vec![SHIRT] }, 0).is_ok())
}

/// Two customers, one shirt. Returns how many were sold.
fn two_customers(delay_ms: u64) -> u64 {
    let (shop, bank) = (shop_with(1), bank_with(&[Answer::Accept; 2], delay_ms));
    std::thread::scope(|s| {
        let other = s.spawn(|| try_buy(&shop, &bank, 1));
        try_buy(&shop, &bank, 2) + other.join().unwrap()
    })
}

fn last_item() -> Outcome {
    let sold = two_customers(20);
    Outcome { ok: sold == 1, lost: SHIRT.cents, what: format!("sold {sold} of 1") }
}

fn two_cores() -> Outcome {
    for round in 1..=20_000 {
        let sold = two_customers(0);
        if sold != 1 {
            return Outcome { ok: false, lost: SHIRT.cents, what: format!("sold {sold} of 1 in round {round}") };
        }
    }
    Outcome { ok: true, lost: 0, what: String::new() }
}

fn paid_twice() -> Outcome {
    let (shop, bank) = (shop_with(1), bank_with(&[Answer::LoseAnswer], 0));
    try_buy(&shop, &bank, 7);
    let charged = bank.charged(7);
    let lost = charged - SHIRT.cents;
    Outcome { ok: lost == 0, lost, what: format!("charged {charged} for {}", SHIRT.cents) }
}

fn failed_refund() -> Outcome {
    let (shop, bank) = (shop_with(1), bank_with(&[Answer::Accept, Answer::Refuse], 0));
    try_buy(&shop, &bank, 7);
    let told = shop.refund(&bank, 7).is_ok();
    let recorded = shop.status(7) == Ok(Status::Refunded);
    let returned = bank.refunded(7);
    let what = format!("recorded as refunded, {returned} returned");
    Outcome { ok: !recorded && !told, lost: SHIRT.cents - returned, what }
}

fn big_discount() -> Outcome {
    let cents = total(&[SHIRT], 8_000);
    Outcome { ok: cents == 0, lost: 3_000, what: format!("total is {cents}") }
}

fn missing_product() -> Outcome {
    let known = line_for(&HashMap::from([(1, 1)]), 99, 1).is_ok();
    Outcome { ok: !known, lost: 0, what: "a product that doesn't exist was priced".into() }
}

fn open_sessions() -> Outcome {
    let (shop, bank) = (shop_with(1), bank_with(&[Answer::Refuse; 3], 0));
    for order in 1..=3 {
        try_buy(&shop, &bank, order);
    }
    let left = bank.open_sessions();
    Outcome { ok: left == 0, lost: 0, what: format!("{left} sessions left open") }
}

fn exact_limit() -> Outcome {
    Outcome { ok: ships_free(20_000), lost: 0, what: "R$200.00 doesn't ship free".into() }
}

fn lost_cent() -> Outcome {
    let sum: u64 = split_refund(10_000, 3).iter().sum();
    Outcome { ok: sum == 10_000, lost: 10_000_u64.saturating_sub(sum), what: format!("returned {sum} of 10000") }
}

fn main() {
    let name = std::env::args().nth(1).unwrap_or_default();
    let outcome = match name.as_str() {
        "last-item" => last_item(),
        "two-cores" => two_cores(),
        "paid-twice" => paid_twice(),
        "failed-refund" => failed_refund(),
        "big-discount" => big_discount(),
        "missing-product" => missing_product(),
        "open-session" => open_sessions(),
        "exact-limit" => exact_limit(),
        "lost-cent" => lost_cent(),
        _ => {
            eprintln!("unknown incident: {name}");
            std::process::exit(2);
        }
    };
    if outcome.ok {
        println!("right");
    } else {
        println!("wrong {} {}", outcome.lost, outcome.what);
    }
}
