#![no_std]
//! A separate, deliberately trivial contract — the ML-DSA-authenticated
//! `pq-account` authorizing a call to *this* contract is the live demo
//! moment, matching the official soroban-sdk `CustomAccountInterface`
//! example's own `Protected` contract almost exactly (see
//! `contracts/contracts/pq-account`'s doc comment). Separate crate so
//! it gets its own deployed address, not bundled into the same wasm
//! as the account itself.

use soroban_sdk::{contract, contractimpl, Address, Env};

#[contract]
pub struct PqProtected;

#[contractimpl]
impl PqProtected {
    pub fn protected(_env: Env, account: Address) {
        account.require_auth();
    }
}
