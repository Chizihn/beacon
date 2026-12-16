#![no_std]
//! A real smart account whose *entire* authentication is a post-quantum
//! ML-DSA-44 signature — not a passkey, not Ed25519, nowhere in its
//! authorization path. Directly satisfies the hackathon's own "Spicy"
//! prompt as literally stated ("a smart account that verifies ML-DSA
//! signatures, new in Protocol 30"), as the wired-in counterpart to
//! `pq-signer-proof` (which only proved the host function itself
//! works, standalone). See docs/ROADMAP.md for why that split exists:
//! `smart-account-kit` has no ML-DSA signer type, so this is a
//! separate, minimal custom account, not a modification of Beacon's
//! real passkey wallet.
//!
//! Implements `CustomAccountInterface` (the real, documented Soroban
//! trait for custom account contracts — confirmed from its own source
//! and official module-level example, not assumed) rather than
//! anything bespoke. `__check_auth` receives the host's own computed
//! signature payload hash and verifies it directly against the
//! account's stored ML-DSA public key — no delegation, no other
//! signer path.

use soroban_sdk::{
    auth::{Context, CustomAccountInterface},
    contract, contracterror, contractimpl, contracttype,
    crypto::Hash,
    Bytes, BytesN, Env, Vec,
};

#[contracttype]
pub enum DataKey {
    PublicKey,
}

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum PqAccountError {
    AlreadyInitialized = 1,
}

#[contract]
pub struct PqAccount;

#[contractimpl]
impl PqAccount {
    /// Stores the account's ML-DSA-44 public key (1312 bytes, FIPS
    /// 204 encoding) at deploy time. There is no admin, no owner
    /// rotation, no fallback signer — this account's entire identity
    /// is this one post-quantum key.
    pub fn __constructor(env: Env, public_key: BytesN<1312>) {
        env.storage().instance().set(&DataKey::PublicKey, &public_key);
    }
}

#[contractimpl]
impl CustomAccountInterface for PqAccount {
    type Signature = BytesN<2420>;
    type Error = PqAccountError;

    fn __check_auth(
        env: Env,
        signature_payload: Hash<32>,
        signature: BytesN<2420>,
        _auth_contexts: Vec<Context>,
    ) -> Result<(), PqAccountError> {
        let public_key: BytesN<1312> =
            env.storage().instance().get(&DataKey::PublicKey).unwrap();
        // The host's own signature payload *is* the message ML-DSA
        // verifies — the same 32-byte hash a classical signer would
        // sign, just checked against a post-quantum key instead.
        let message: Bytes = signature_payload.into();
        let context = Bytes::new(&env);
        // Panics on a bad signature (same host-function behavior
        // confirmed in pq-signer-proof) — Soroban auth treats any
        // panic in __check_auth as a rejected authorization.
        env.crypto()
            .ml_dsa_44_verify(&public_key, &message, &signature, &context);
        Ok(())
    }
}

mod test;
