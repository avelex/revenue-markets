use crate::state::*;
use anchor_lang::prelude::*;

impl Quote {
    pub fn live(&self, day: u32) -> bool {
        self.owner != Pubkey::default() && self.day == day
    }

    pub fn hit_by(&self, side: OrderSide) -> (u64, u64) {
        match side {
            OrderSide::Buy => (self.ask_price, self.ask_size),
            OrderSide::Sell => (self.bid_price, self.bid_size),
        }
    }
}

impl VenueState {
    pub fn quote_of(&self, owner: &Pubkey, day: u32) -> Option<&Quote> {
        self.quotes
            .iter()
            .find(|q| q.owner == *owner && q.live(day))
    }

    pub fn best(&self, side: OrderSide, size: u64, day: u32, taker: &Pubkey) -> Option<usize> {
        let mut best: Option<usize> = None;
        for (slot, quote) in self.quotes.iter().enumerate() {
            let (price, available) = quote.hit_by(side);
            if !quote.live(day) || quote.owner == *taker || available == 0 || available < size {
                continue;
            }
            let wins = match best {
                None => true,
                Some(current) => {
                    let (best_price, _) = self.quotes[current].hit_by(side);
                    let improves = match side {
                        OrderSide::Buy => price < best_price,
                        OrderSide::Sell => price > best_price,
                    };
                    improves || (price == best_price && quote.seq < self.quotes[current].seq)
                }
            };
            if wins {
                best = Some(slot);
            }
        }
        best
    }

    pub fn consume(&mut self, slot: usize, side: OrderSide, size: u64, min_size: u64) {
        let quote = &mut self.quotes[slot];
        let left = match side {
            OrderSide::Buy => &mut quote.ask_size,
            OrderSide::Sell => &mut quote.bid_size,
        };
        *left -= size;
        if *left < min_size {
            *left = 0;
        }
        if quote.bid_size == 0 && quote.ask_size == 0 {
            *quote = Quote::default();
        }
    }

    pub fn mid(&self, day: u32) -> Option<u64> {
        let bid = self
            .quotes
            .iter()
            .filter(|q| q.live(day) && q.bid_size > 0)
            .map(|q| q.bid_price)
            .max()?;
        let ask = self
            .quotes
            .iter()
            .filter(|q| q.live(day) && q.ask_size > 0)
            .map(|q| q.ask_price)
            .min()?;
        Some((bid + ask) / 2)
    }

    pub fn post(&mut self, mut quote: Quote) -> Result<()> {
        for other in self
            .quotes
            .iter()
            .filter(|q| q.live(quote.day) && q.owner != quote.owner)
        {
            let crosses = (quote.bid_size > 0
                && other.ask_size > 0
                && quote.bid_price >= other.ask_price)
                || (quote.ask_size > 0 && other.bid_size > 0 && quote.ask_price <= other.bid_price);
            require!(!crosses, PerpError::QuoteCrossesBook);
        }
        let slot = self
            .quotes
            .iter()
            .position(|q| q.owner == quote.owner)
            .or_else(|| self.quotes.iter().position(|q| !q.live(quote.day)))
            .ok_or(PerpError::BookFull)?;
        quote.seq = self.next_seq;
        self.next_seq += 1;
        self.quotes[slot] = quote;
        Ok(())
    }

    pub fn remove(&mut self, owner: &Pubkey) -> bool {
        match self.quotes.iter().position(|q| q.owner == *owner) {
            Some(slot) => {
                self.quotes[slot] = Quote::default();
                true
            }
            None => false,
        }
    }
}
