//! The bank, and a simulated one that can be slow, lose an answer or refuse.

use crate::sync::Mutex;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BankError {
    Timeout,
    Refused,
    WrongRefund,
}

pub trait Bank: Sync + Sized {
    /// Opens a payment session. It closes itself when it goes out of use.
    fn open(&self) -> Session<'_, Self>;
    /// Charging twice with the same key charges once.
    fn charge(&self, session: &Session<Self>, order: u64, key: u64, cents: u64) -> Result<(), BankError>;
    fn refund(&self, order: u64, cents: u64) -> Result<(), BankError>;
    fn close(&self);
}

pub struct Session<'a, B: Bank> {
    bank: &'a B,
}

impl<B: Bank> Drop for Session<'_, B> {
    fn drop(&mut self) {
        self.bank.close();
    }
}

/// What the simulated bank does with one request.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Answer {
    Accept,
    Refuse,
    LoseRequest,
    LoseAnswer,
}

#[derive(Debug, Clone, Copy)]
pub struct Step {
    pub delay_ms: u64,
    pub answer: Answer,
}

struct Charge {
    order: u64,
    key: u64,
    cents: u64,
}

struct Books {
    steps: std::vec::IntoIter<Step>,
    charges: Vec<Charge>,
    refunds: Vec<Charge>,
    open_sessions: u64,
}

/// Follows its steps one request at a time, then accepts everything.
pub struct SimulatedBank {
    books: Mutex<Books>,
}

fn sum_for(entries: &[Charge], order: u64) -> u64 {
    entries.iter().filter(|e| e.order == order).map(|e| e.cents).sum()
}

fn wait(ms: u64) {
    if ms > 0 {
        std::thread::sleep(std::time::Duration::from_millis(ms));
    }
}

impl SimulatedBank {
    pub fn new(steps: Vec<Step>) -> Self {
        let steps = steps.into_iter();
        SimulatedBank { books: Mutex::new(Books { steps, charges: vec![], refunds: vec![], open_sessions: 0 }) }
    }

    pub fn charged(&self, order: u64) -> u64 {
        sum_for(&self.books.lock().unwrap().charges, order)
    }

    pub fn charge_count(&self, order: u64) -> usize {
        self.books.lock().unwrap().charges.iter().filter(|c| c.order == order).count()
    }

    pub fn refunded(&self, order: u64) -> u64 {
        sum_for(&self.books.lock().unwrap().refunds, order)
    }

    pub fn open_sessions(&self) -> u64 {
        self.books.lock().unwrap().open_sessions
    }

    fn next_step(&self) -> Step {
        let next = self.books.lock().unwrap().steps.next();
        next.unwrap_or(Step { delay_ms: 0, answer: Answer::Accept })
    }
}

impl Bank for SimulatedBank {
    fn open(&self) -> Session<'_, Self> {
        self.books.lock().unwrap().open_sessions += 1;
        Session { bank: self }
    }

    fn close(&self) {
        self.books.lock().unwrap().open_sessions -= 1;
    }

    fn charge(&self, _session: &Session<Self>, order: u64, key: u64, cents: u64) -> Result<(), BankError> {
        let step = self.next_step();
        wait(step.delay_ms);
        match step.answer {
            Answer::Refuse => return Err(BankError::Refused),
            Answer::LoseRequest => return Err(BankError::Timeout),
            Answer::Accept | Answer::LoseAnswer => {}
        }
        let mut books = self.books.lock().unwrap();
        if !books.charges.iter().any(|c| c.key == key) {
            books.charges.push(Charge { order, key, cents });
        }
        if step.answer == Answer::LoseAnswer { Err(BankError::Timeout) } else { Ok(()) }
    }

    fn refund(&self, order: u64, cents: u64) -> Result<(), BankError> {
        let step = self.next_step();
        wait(step.delay_ms);
        if step.answer != Answer::Accept {
            return Err(BankError::Refused);
        }
        let mut books = self.books.lock().unwrap();
        let left = sum_for(&books.charges, order) - sum_for(&books.refunds, order);
        if cents == 0 || cents > left {
            return Err(BankError::WrongRefund);
        }
        books.refunds.push(Charge { order, key: 0, cents });
        Ok(())
    }
}
