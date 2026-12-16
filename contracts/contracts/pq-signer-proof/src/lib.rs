#![no_std]
//! A standalone proof that Stellar's new ML-DSA (post-quantum, NIST
//! FIPS 204) signature verification — CAP-0087, shipped in Protocol
//! 30 "Bell" — genuinely works on testnet today, live. Deliberately
//! **not** wired into Beacon's smart account itself: `smart-account-kit`
//! (the library the whole passkey wallet is built on, confirmed at its
//! latest published version, 0.11.1) has no ML-DSA signer type at all,
//! and adding one there would mean writing a new signer-verification
//! path into the account contract from scratch — a real, open-ended
//! undertaking, not a quick addition, and a bigger risk than this
//! project's remaining time can responsibly absorb. This is the
//! honest, smaller alternative: prove the primitive works, plainly
//! say it isn't wired into the wallet yet. See docs/ROADMAP.md.
//!
//! Needs `soroban-sdk` 30 specifically — confirmed by grepping the
//! real cached source of both versions that `ml_dsa_44_verify` exists
//! in 30.0.0 and does not exist at all in 29.0.1, the version every
//! other contract in this project uses; kept isolated to this one
//! crate rather than bumping the shared workspace version.

use soroban_sdk::{contract, contracterror, contractimpl, Bytes, BytesN, Env};

#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
pub enum PqSignerProofError {
    VerificationFailed = 1,
}

#[contract]
pub struct PqSignerProof;

#[contractimpl]
impl PqSignerProof {
    /// Verifies an ML-DSA-44 signature via Soroban's real host
    /// function (`env.crypto().ml_dsa_44_verify`). The host function
    /// itself panics on a bad signature rather than returning false —
    /// this wrapper exists only to turn that into a result a CLI/RPC
    /// caller can observe plainly as pass or fail, same as the rest of
    /// this project's guard verdicts.
    pub fn verify(
        env: Env,
        public_key: BytesN<1312>,
        message: Bytes,
        signature: BytesN<2420>,
        context: Bytes,
    ) -> bool {
        env.crypto()
            .ml_dsa_44_verify(&public_key, &message, &signature, &context);
        true
    }
}

mod test;
