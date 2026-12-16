#![cfg(test)]

use super::*;
use soroban_sdk::Env;

// `Hash<32>` is only constructible via the trusted host path (its
// constructor is `#[cfg(test)]` *inside soroban-sdk's own crate*, not
// visible to downstream crates — confirmed directly, not assumed,
// after an initial attempt to construct one here failed to compile).
// So `__check_auth`'s real ML-DSA verification path can't be unit
// tested in isolation the way `pq-signer-proof`'s `verify()` was —
// that's exactly what it wraps, and `pq-signer-proof`'s own tests
// already prove the same host function call works correctly against
// real ML-DSA-44 data. What's specific to *this* contract (storage,
// construction) is what this test actually checks; the real auth
// path is proven live on testnet instead (see docs/ROADMAP.md).

const PUBLIC_KEY_HEX: &str = "91197226f336f84bcced0387b943ac2d55ca42aad8874fb1d0e3850c31ba2962d4d6f6accd8536a253615b90157f05f0aa88deca4aa25fced5768a436115da6a53659617d56cab4d2700d5b84d66a620e61f5124457b542406e94801c1786294301360880a8932d3c4e52e00a702960f5094543096a4195639dad105aea7363192d76c4c9f3c93c3abe2ae23ea20d28542727e5d48dd844ab83b48b66fcb68c2caa6c673b7734c05bfcb9b5b5ba07e3dc24169a793916c6f3a4348110ecd709186a7a55fd2e030a771d5bf5be9a21dc2241bbe6c27d51066ba7b7733bc277d18bb56a8eb2d7e5aedc7934d7fb78b03c48a5e27d357c040dd4c0b30feaf9beac045060900e64eb986ec48eaebd395e507dfbacce357c6d3c04fafbf5eeeaad3fec6b78a6d2848299d131fa77d7ff752a34787c6f2f95cd18f7d540a3e3b2d7cf2fbec453a3bd63851d3daa821d074bf3b9a97d851d039efcd5f1ef809c957ea5bfc50a2a99333f66ff096758c6ae5483776bc5ca77786b199100647a7f6ac65fa6bd9a7a0281650e6d3d168fb39c79757b580896c4b7a4e700adc343ec7267b5e012660d87bf822061b68332201913aa7652e6c4e7b6676df0cec5127c04415e3a792189b1a6ac6cc8e7c5c532f885443e7c1e54f57732b7b4d70a8639ffe2cd5a1462d4520c60dac750171ab3d271546842bda97b08fc6a981af5d01b6fad6b72627fd14bfcfdfd13751619e59807ebc7dbdcc5f3c5fa253d05856de7822878378752576b5a081018b98ca4878175499898292058f18d1505a758a0ed2de10382986cc7565d91df4c8e53b214e7aca25f70b30f21d3d9e1b3fe53b8c7db8f1480306b0822a05396de85b962f6e22ab10252097463ec39bd20aaa8a949b0970d960fbab69d1ac017974744c1c3b6ef990b3d6d231241937e4f9f5d9b9a86407ab06cc76d71f624ed27b09ef8af0e470d451aeb159200a41e0a22b64ec3c95680e89fac8af0e2ddf7290e121048bc7300d4698dddfa43e50c634583d89c3698b3f6c990b839748ee8eb621731dbb2ebfbf3cc87e2fbbfa98a0d12e0a2bbf93435f6c33121ceb4769071d91cff1e7c87dda22ebfcd5a73152c929c93b5ee457163b8d955536952c36856337cb235b191cbf1797f6365fce490cb7e4683978696b7e15bc6a8aa7b209bd45f6ab5680f922c45c67295ec223a1e1b6894a96be4d3e7d1ace9d90be0f2fa4c2e44ff0add99b6c2249da7c0084c568d8734ea21d10fe99b3148aa844b4d5b9a00234f800084361b4b4bae5b0167eccf18ed0bdc66f2b47397071455976bd3d6dd6956a3046805c5575f333f044581c28270f49f5214a87ec5be2f76c23e4153125fd1940f157d9d397150c17b97a818baae07630ae99eefa60db305632557f31ece4c1e9cac97a216570e0e3a159f4519bfc32acfc9b9a4162037c312653617f8f0a97dfad6adcafd2e399a89849733b8dd7a4d47a2ee2ed010fde4b68f786ed064b792e7775942c48dc1bbb0ab3073af27f9ed6b1c38409510b8a61d0c412df72f30f8a7cb25fa3b9cae6b38177ced9b58d80a56e99bdc46a4f5f5e79731ceff5434c1a816c074106eda8c5f9f9a2cb801d74a52df8d6e5657710b58d117c99aa9378e8aad8744fed8329aa862204a71ed405af102769f9ff0a8e4942cc387654c421b710087ffe01152290ffc1c3f524ced7b5e241d9f977b7f9d03f5dc72b021f3190c22d986452c7dacada0d0c9881ac85c46fececcb6fdf6142f6d31d6c5f296aa83799fb377da9b7e86237bb4d1034a135192891dbf346fa1d52602affb7833d834798c41f766cd4a3947a63f79fc1ab1a0fed01";

fn bytesn_from_hex<const N: usize>(env: &Env, hex_str: &str) -> BytesN<N> {
    Bytes::from_slice(env, &hex::decode(hex_str).unwrap())
        .try_into()
        .unwrap()
}

#[test]
fn constructs_and_stores_the_public_key() {
    let env = Env::default();
    let public_key: BytesN<1312> = bytesn_from_hex(&env, PUBLIC_KEY_HEX);
    let contract_id = env.register(PqAccount, (public_key.clone(),));

    let stored: BytesN<1312> = env.as_contract(&contract_id, || {
        env.storage().instance().get(&DataKey::PublicKey).unwrap()
    });
    assert_eq!(stored, public_key);
}
