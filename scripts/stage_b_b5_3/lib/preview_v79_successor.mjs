import { createHash } from "node:crypto";
import fs from "node:fs";
import { isDeepStrictEqual as equal } from "node:util";
import { checkPreviewAuthorityEnvelope, previewAuthorityClaimMatches } from "./preview_authority_envelope.mjs";
import { claimPreviewAttempt, previewAttemptStorePath, privateDirectoryIdentity,
  sameDirectoryIdentity } from "./preview_operation_custody.mjs";
import { V79_MAPPING_MATERIAL, verifyV79MappingMaterial } from "./preview_v78_successor.mjs";
import { parseStrictJson } from "./strict_json.mjs";
import { validateStandingLocalExecution, validateStandingLocalReceipt } from "./preview_local_standing_admission.mjs";

const design = "docs/active/project/design/gc-stage-c-visual-workspace";
const evidence = "docs/active/project/evidence/v3_media_companion/v3-completion";
const oldRun = "gc-b6b-20261208T092838Z";
const oldAuthorization = "authorization-hpreview-c3b-20261208T092838Z";
const ref = (path, sha256) => Object.freeze({ path, sha256 });
export const V79_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v79-reviewed.json`, "e3d9deae4380a2ab4240cf28be28db33fa8e0358128f62a4afadd9ab54e17c4e"),
  terminal: ref(`${evidence}/hpreview-${oldRun}/preview-terminal.json`, "ccaf3a3417a8876ada49ba73b7329b0868d5ff596b29b1b79f264a587c830235"),
  controller: ref(`${evidence}/hpreview-controller-${oldRun}/controller-exit.json`, "cfbfcb3dfe6a1a555c9bfe66ccac1745bc0272f16f93186482fd5637b9d91fa0"),
});
export const V79_SCOPE = ref(`${design}/242-hpreview-post-v79-offline-scope.json`,
  "dc65f28d2c44aa2573eea8eaa7902e2690655bafd7b969ca2bec4233a8f4c933");
const v80Run = "gc-b6b-20261208T141234Z";
const v80Authorization = "authorization-hpreview-c3b-20261208T141234Z";
export const V80_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v80-reviewed.json`, "f0a9a5f3a9c957949bc0289fd9bf54e38287d653018c5a33eb67fa5e8e9e380a"),
  review: ref(`${design}/242-bounded-B-prelaunch-v80-independent-review.json`, "7024d04566c6515606365f844aa0d46421ef2eff556f0b86131b39ff2b3a12fa"),
  localQualification: ref(`${evidence}/hpreview-standing-local-gc-b6b-20261208T134634Z/qualification.json`, "6fee1757b78ef87297c928e216279f5e96a0c1ab0aa17e73b1591a5d9327f7ec"),
  preflight: ref(`${evidence}/hpreview-${v80Run}/preflight-failure.json`, "e1667a886d2f0d71095c8e94a625ea09541e0f2dab525fd1de62ab8267f14c3d"),
  controller: ref(`${evidence}/hpreview-controller-${v80Run}/controller-exit.json`, "56b9249f9ef8843f25bea99107a977499ddaf935aa9b4e1e5626d1682e3c6e97"),
});
export const V80_SCOPE = ref(`${design}/242-hpreview-after-v80-admission-scope-proposal.json`,
  "5892992f89e0d9ab34592e87ef7510c82d910d947dd91835faacaa00c61a4131");
const v81Run = "gc-b6b-20261209T002729Z";
const v81Authorization = "authorization-hpreview-c3b-20261209T002729Z";
export const V81_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v81-reviewed.json`, "0000ee10e90f27187bbb267865bde3f8822b3e8df30df90fd3efc59ce00831dc"),
  review: ref(`${design}/242-bounded-B-prelaunch-v81-independent-review.json`, "0d0e0a99bda8ef6055a1d9a83c2d9e0f0c80fbfa7db13e55ce0b0d530a3a969b"),
  localQualification: ref(`${evidence}/hpreview-standing-local-gc-b6b-20261209T001929Z/qualification.json`, "ed6651df7c16e9c51942d707e65ee678f1aa6ba7f67b02a45d1a0aa83f515310"),
  preflight: ref(`${evidence}/hpreview-${v81Run}/preflight-failure.json`, "f4884a29aaaf2fe672f957d6d48cca0d5329bf75dc5775573d929589706864de"),
  controller: ref(`${evidence}/hpreview-controller-${v81Run}/controller-exit.json`, "af706af941321033ade53a3fc6cd54284b58b5efd6911497bcee312673a3c52b"),
});
export const V81_SCOPE = ref(`${design}/242-hpreview-after-v81-admission-scope-proposal.json`,
  "ce30bf5355cc1300e9e88b2da610ae51acf1105577a28b1d32ec2b6d4b9444db");
const v82DualRun = "gc-b6b-20261209T050346Z";
const v82LocalRun = "gc-b6b-20261209T050345Z";
export const V82_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v82-reviewed.json`, "c8b316794911046ca5b3c5c1178fd537e6a69cfc930161f3851495256c3f4f4e"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v82LocalRun}/qualification.json`, "0496bd437a856c87482a7d8ef0c5e4755b5a443c7de0d1c5872cdd4ee61ede1c"),
  controller: ref(`${design}/242-hpreview-v82-local-only-closeout.json`, "3d27b085236a8f884408c22e35d310d8abdb8cdead70fcd20f6a390ec7645690"),
});
export const V82_SCOPE = ref(`${design}/242-hpreview-after-v82-admission-scope-proposal.json`,
  "df986364ae702863cac22dee32afe0f70060fd1937fa057d6b694445146bf7b2");
export const V82_STANDING_DIRECTION = ref(`${design}/242-hpreview-standing-user-direction-2026-12-09.json`,
  "00a81eed4d704cb688cdcf7773aee5636f72720b003d5cadb29aac7df89aad43");
const v83Run = "gc-b6b-20261209T053631Z";
export const V83_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v83-reviewed.json", "0b0ca03c9568e760e82da0ea657aaa91576b1473c9018b3b418239accaf02d3e"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v83-independent-review.json", "8cc973d39f300d3a891d08f2a571259060bf0841c166c8a0a3759ceb2a47471f"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T052131Z/qualification.json", "6ace99cd71dfc247b62b6961969cb154dd4caf3b3cf414c4656bf66870de4c0a"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T053631Z/controller-exit.json", "89a16a1bbc4c4e2ce665fa29314e900749f0e53204d949fe957760de06ab0107"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T053631Z/preview-terminal.json", "d68aedd89e0b5017f0e7525f9827600f2f021796c7425a9a2c6917b84fd76ba8"),
  stop: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T053631Z/runner-stop-observation.json", "d20e0d6cbe2eb5911af2d6c9848fb70891fe29dc310127f3e39c16a0fdb69f9d"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T053631Z/PAYLOAD_MANIFEST.sha256", "4ce89a652f15f13505c7a09c3d6a7f7dab5ace649405060f8c9f21609ba53656"),
  stopManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T053631Z/RUNNER_STOP_OBSERVATION.sha256", "c2f9e02b545b0bf89e76d0bb7b470b232f0cf7d5d5200e081e2353976b82ebc6"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v83-execution-closeout.json", "758b70ad9e83f57d4621e7d21cb9bd35d598a3c0a1ca27c7825fbfd23a48c9f6"),
});
export const V83_SCOPE = ref(`${design}/242-hpreview-after-v83-admission-scope-proposal.json`,
  "2f003f2a3d406db9a8a0bed943b3cf42ac1f61054eb8c23e69397ffdc1171795");
const v84Run = "gc-b6b-20261209T055558Z";
export const V84_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v84-reviewed.json", "4b5b5169b7e6a066f161ed2c9147d7a8545450eb69e2294ef9172b30d213fd61"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v84-independent-review.json", "65839bdd221e893eda10cf0a8871ac911114965cc12c8a7e2873ab9041fc4e63"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T054058Z/qualification.json", "a572528d6ace59e1ca0629b6f384878e7c78eb63f6630b01f7cd40dd1d4883ee"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T055558Z/controller-exit.json", "cad8b56615b1a4eaf52e4d8f0a1b8fde698ff9d7df8f61585740ee7596b52cb0"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T055558Z/preview-terminal.json", "cb2f632e8b014a32a2df16d5a066ed2dbae5dad8e425ecde9be53a7b145fb2bb"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T055558Z/PAYLOAD_MANIFEST.sha256", "84ec122edd91e935394d17fca72dcecda0e0ac0045b9669b817a796487aba64d"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v84-execution-closeout.json", "3b7bc2e181d1ca45ed549c8269a6ed8d09c2dffb2f242d95336c9c369024dd74"),
});
export const V84_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v84-admission-scope-proposal.json", "ae6b78076c39e67c54ac3d594dbdfd3171d16871ad2121e91baeac42af8fdc73");
const v85Run = "gc-b6b-20261209T062321Z";
export const V85_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v85-reviewed.json", "b5267472c3e92cd34c60533ee0dbdedfdfc3f1bdef4f3da89ce9fe2b184794db"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v85-independent-review.json", "0f4e5cb6f05dfeed509fe6942e4bcd0feef52ecb7bfb02324b2e0fb8ce28a8ed"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T062321Z/controller-exit.json", "6bd68f74b55be77c249559ab5a25cf4b0ed1dd5362dfa31118a5198bbb6f39ac"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T062321Z/preview-terminal.json", "e242b85944fd56971aaad188b05798ad33e019b3d76329154a3e493d2ce32c96"),
  stop: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T062321Z/runner-stop-observation.json", "6bc6ac8bdbb390bb9378fb6335393948eff08452bdc493e7f03bc27ae8149948"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T062321Z/PAYLOAD_MANIFEST.sha256", "48769edd02b0509de7f3cffa355aca80fdca78179a5225d46b7d057ad532aeba"),
  stopManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T062321Z/RUNNER_STOP_OBSERVATION.sha256", "d6f8faec924929a9e162bcca59f01a68b55352d2e1d87a93062580c1f6cedc90"),
  supplementalDisposal: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v85-supplemental-disposal.json", "11898c2e1731599bb3cb86c6618359fbfa7797465670cd50bc59d3b54ae27e4c"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T060821Z/qualification.json", "2e047bfdc4f64b8f86e7442b96091367ce5687a989f568c0f2ae017ee7e3eac8"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v85-execution-closeout.json", "4e48e7ecb360aef775ae746ac06f09018a7af8205aa6a224407a6dda0834914c"),
});
export const V85_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v85-admission-scope-proposal.json", "2f2e9fb1fef0ec394e0f6ab67f57dd67aabba722f7fe7e3439b7a46deef014f9");
const v86Run = "gc-b6b-20261209T064207Z";
export const V86_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v86-reviewed.json", "f6ff9c2eff5b427b5ac423abd709c42b760d4b565843610263abec502213e68d"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v86-independent-review.json", "6c7d2a3d6a3fdb9d6e570b07ea0f7c8ccdab4490298d72e365c917cd9f18efe6"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T064207Z/controller-exit.json", "2cb119584c75839e8a0fe121dcca9d9153429309fe70f63dab0c6af6bc2b170c"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T064207Z/preview-terminal.json", "a43fa30a0065068cc9da592ad32d86d934e389f23f89d29493024374acf97714"),
  stop: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T064207Z/runner-stop-observation.json", "359535f9db8063e9b40efd3865c47cd9dd1ae4dd31a102ec14ab9d6fe5442505"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T064207Z/PAYLOAD_MANIFEST.sha256", "5c1b4a61f75b06ea4ef3c5c235866cf0b7934196ae6785e772047317bb96a40c"),
  stopManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T064207Z/RUNNER_STOP_OBSERVATION.sha256", "170817188ad2dbdbfcbbafecac8191a507a00ca995f0018a80094127c8edff84"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T062707Z/qualification.json", "dbdcc2e32747677a96c844f035c0ab3f6db72a369a7032627cae0dab14b019ce"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v86-execution-closeout.json", "4e5308c66d4f62c7ecf919547eccc3475b3edcd3910bd80711b36488073abac5"),
});
export const V86_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v86-admission-scope-proposal.json", "0250b26848216320ac62b22982d4b229a59181ccb24b411934af5cb914a1f73d");
const v87Run = "gc-b6b-20261209T064239Z";
export const V87_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v87r1-standing-local-plan.json", "93678d07ebfac066725ea9c443bd112204d3d82c467288b4f9d310be282eb719"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v87r1-standing-local-review.json", "5bcdb0980d348682e397e68755553275b0a58ab59e320bb3fc6dfc400bc844a8"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T064239Z/browser-observer.json", "93296b686e242786c8139ebad44c51e05ff5ff794a1a2247a659517fe9ca4434"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T064239Z/qualification-no-go.json", "f592699be035937af5482f203b92d05df97ddb0239887941d8a356deac3ddacb"),
  observerManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T064239Z/BROWSER_OBSERVER.sha256", "56f483eb8c7712ab64790638d7d4c4bfa100098a3299e23b7ccf5cba93823693"),
  intent: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v87r1-execution-intent.json", "502564e12130ea30f0e29fafcaa2d45dcb469457d93207f2dbbb78cfd79cfe7e"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v87r1-local-observer-closeout.json", "fad0f9bde95b13ed42adecf8ab69d53c09ac7309d0c732ea1493e940d63b7a80"),
  previousDualPlan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v86-reviewed.json", "f6ff9c2eff5b427b5ac423abd709c42b760d4b565843610263abec502213e68d"),
});
export const V87_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v87-admission-scope-proposal.json", "3173f594cde926bbf447487fd44db9795512b4f5610b4f54ca378ebdcce59b0e");
const v88Run = "gc-b6b-20261209T065332Z";
export const V88_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v88-standing-local-plan.json", "c21fc83233d22ce4bac776ca66ab6ab2806ddce43a954096913d1821610a6f35"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v88-standing-local-review.json", "d86c692225601b550741f152e5b80a35aea0d0250bde28c2cbbeb67b3fbacc5a"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T065332Z/browser-observer.json", "6678661ab722e2ec854f187bd4da1873b8569b754317ca3a2049037c6e6a325a"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T065332Z/qualification-no-go.json", "88228f994d47b1da23ac28e92018cd00b848973b2d1750f644a9a436686ed410"),
  observerManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T065332Z/BROWSER_OBSERVER.sha256", "91b468edbf57cc218a716944013b3fa05f56f098e289c64638abf93bde115471"),
  intent: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v88-execution-intent.json", "b0ad3e0cb144bd2c0a49c6d32612c65d124800429f1704a42f09356c33bf9948"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v88-local-observer-closeout.json", "58b2bc04ef01cc494a636c0a5b656a913b9babfb18776f1391480f7fb586777a"),
  previousDualPlan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v86-reviewed.json", "f6ff9c2eff5b427b5ac423abd709c42b760d4b565843610263abec502213e68d"),
});
export const V88_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v88-admission-scope-proposal.json", "def12b829e68c2d5fa9e154d41e8050df311507dc0fdcff54d8a207a580eb0d2");
const v89Run = "gc-b6b-20261209T071755Z";
export const V89_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v89-reviewed.json", "b008f8b56812ceaa6832b4baf6b79e4482960ef96851960ab742042bb5b24cca"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v89-independent-review.json", "030c215acaba9c798d06bae2878f8e82d0aedf01951cfc6210bb0ef174d834a8"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T071755Z/controller-exit.json", "54d118e499ca2a6521bd5f58c91ae25304b115d07b41c493ef9a97d175ef15de"),
  preflight: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T071755Z/preflight-failure.json", "098789d584022b3647e600202539a7c1e82234fa17cee25497e1f73284ac4e6c"),
  preflightManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T071755Z/PREFLIGHT_FAILURE.sha256", "e1eeb3b040d51376d5e24fe258be317925d81c4c429cdc1ac4658c32aa967ea9"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T070255Z/qualification.json", "d7bc9ca424badd15f9a75ff8680826455e0a4fda5da24d39e176cad775a3e2b1"),
  browserObserver: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T070255Z/browser-observer.json", "573315e5c301fb75ab2e3a94593bfad4780730c524668e4404d4f217c649f6a8"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v89-execution-closeout.json", "2944a2ba45aa725d122c635fee20a1e0491ebf8efe222ac2ceb025ad9f3c647d"),
});
export const V89_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v89-admission-scope-proposal.json", "7cbbbd965975c837ad3c62002452b95235e9e6f47304ee8cba141d3050bd286b");
const v90Run = "gc-b6b-20261209T073502Z";
export const V90_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v90-reviewed.json", "886ddd7811a9f247d7053e587a44e045409c7e04373faad93a53b2d2f7d6e66a"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v90-independent-review.json", "39f592320ce87d23eda4078ccadab46929f0a5cbfb64619c62f05193a74f6687"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T073502Z/controller-exit.json", "84080f6d52aee6cbc79aa532a39a5e608f5fec68c6a0e19325de1828c7c36bfe"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T073502Z/preview-terminal.json", "207d7da61511ce53c765e099ef8c087e9dbff808cfd9822be97ab50b901fb9ad"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T073502Z/PAYLOAD_MANIFEST.sha256", "2eeb18464625e865a4856a54082ef2ef9d52b4be9cde0c0894af021d66532964"),
  stop: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T073502Z/runner-stop-observation.json", "4a4a5a16f6cacb40b64f144c408e335ddcab70b14366968ebe45b732a560ceba"),
  stopManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T073502Z/RUNNER_STOP_OBSERVATION.sha256", "f8f9d58839b544578c737e94f849873d913cc1a67e612f72767c3a3c1520a69b"),
  cancellationObservation: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T073502Z/cancellation-observation.json", "43113b47513712ea319c464c88eb97edfe007b029b8f54930d67ef7b636951af"),
  cancellationManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T073502Z/CANCELLATION_OBSERVATION.sha256", "fe03eed53e6f9ab3071632e3aa735fd9a579202c1266ffb1b65e190521d501bc"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T072002Z/qualification.json", "4587459b8449d6dcd19be218764f387229fb9f7e6222135401eb03d1188d2c4b"),
  browserObserver: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T072002Z/browser-observer.json", "8ba614d520eb58fe16f757a0293282c67ca845c62bce8ba9eaacea0b6b386364"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v90-execution-closeout.json", "3e1af1f1af3a3d116795b1f59c2f606b80f2a48fef89cbd555f575a19945cc73"),
});
export const V90_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v90-admission-scope-proposal.json", "182d423ce624d32ec7345a32f6c6bf49920a1ea8e32dc9ff2a32a02c429f89bd");
const v91Run = "gc-b6b-20261209T075625Z";
export const V91_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v91-reviewed.json", "c2fa92bcc9f53a409fb86ec6ef9878d6e32af6aae24f8f0d91a9f6458eb61aa6"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v91-independent-review.json", "c53827c7002b5c865a26946a73df9eb1a32b306d35cf05861c83ad96fddfb244"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T075625Z/controller-exit.json", "af40361f83caf2d536d3e6804b3a4b7de7c85eda35df38cfb21bbbe886003907"),
  preflight: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T075625Z/preflight-failure.json", "ea623ef8a0bfd37653f518b536a56b69e7a317df4379caf4c7f3ce22464e520f"),
  preflightManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T075625Z/PREFLIGHT_FAILURE.sha256", "48bf0084fcb316e00be5397fb6bb2f9cacc5fe95a2538b326c9a2a317aabee28"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T074125Z/qualification.json", "51ae5bf51cce5131cf2433cc59e3db96a89d4dc2a56b097195cd025167fd82a4"),
  browserObserver: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T074125Z/browser-observer.json", "661da10cb25a4e31004a8e6dd357dd0541a13ab629dfff7aed3ea3c9e92c539a"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v91-execution-closeout.json", "41f8efa03d1af31efda35f92a95d14c65c0a05d8eb8786381d9f0ad33cdb7cb5"),
});
export const V91_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v91-admission-scope-proposal.json", "ccfe4fde56e4ee212e8dfb3793c89a934b0b0c8abb0b0259eda6013dac7369d0");
const v92Run = "gc-b6b-20261209T081902Z";
export const V92_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v92-reviewed.json", "7d0eae32afc12e6e04b0df6b2ef06635897da4c84f9eec8f9b88de5fbce10183"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v92-independent-review.json", "20b88bcdbb239f6cbfbe40add2c8ac0e359c60996d402a37f4a5c58d4f5b9662"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T081902Z/controller-exit.json", "ec02c92f8934720ba023e47138221c3f0dc0d4aa9bda2e101275a9129a5a5180"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T080402Z/qualification.json", "8b114665904466f3bc36bac2bd9edd0047b9308d710c260361956fb7aaac283b"),
  browserObserver: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T080402Z/browser-observer.json", "8db00b12c8e47f42455c86ea016b5eb221185182611c9ef08510aea59bf5e5d1"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v92-execution-closeout.json", "9db7909b41c66ad86003c07e3da2b6b573d7ac8c1c9c8678f7a5f7eb4505e96c"),
});
export const V92_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v92-admission-scope-proposal.json", "1c38399bc146cd86b9933bdd38836a9fa5d4b615a9a553b50285ed24b1ac317e");
const v93Run = "gc-b6b-20261209T083403Z";
export const V93_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v93-reviewed.json", "e561f2ed58eaa7f9622a75cb343537f041a418273ef59251d99dbb88a0e2640a"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v93-independent-review.json", "bb7f14abfa2e21e8949fbfc5f5b0d0c9e4869483b89c79b16bdaa08db63bc8d3"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T083403Z/controller-exit.json", "4d9d70c661785431e031e66dfc79ecf3596c49c53ab677a2dae8acd8e9f93b5e"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T083403Z/preview-terminal.json", "ebcb0b9f4015e214d36b50238e768fd221bd91d2f9804da8681dc136171f1ab3"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T083403Z/PAYLOAD_MANIFEST.sha256", "6110bb0916de5af614fb273c69a7db3bf43ad6f65e085240d2f7eff206e7b464"),
  graphRefusal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T083403Z/graph-refusal.json", "9c653a5e2d550e15f9c27f16489e6e781ac7be78a9ea088f349ae3fd465b8d94"),
  graphManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T083403Z/GRAPH_REFUSAL.sha256", "d192c5ba46372c310004d5fd3ab9eb04e7e8d588a9bb0fa6333987123785537d"),
  stop: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T083403Z/runner-stop-observation.json", "47289298981ea15c4e58d24c5cf6c6be0ba4e5cac917035ab7d1a38f31a0f6f4"),
  stopManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T083403Z/RUNNER_STOP_OBSERVATION.sha256", "8f8b036902c1d020424386ca39aaad5d61d540a4a733f0a60b49fa8703e10bf6"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T081903Z/qualification.json", "d9811bf779e76edc18b89a920cbc4e591cff4d24ab9d5a782486546f40e6a9a1"),
  browserObserver: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T081903Z/browser-observer.json", "f3d971df91c825e98a58accbf7f3b77ec64c9ab4670b575d3b3c7b58fa20cfb1"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v93-execution-closeout.json", "0da273221f568664fcd51a818c8a67d5ec524907331e7f6b0a819b382d497104"),
});
export const V93_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v93-admission-scope-proposal.json", "9cd1c1a52ba345297fee367d8151ca37acd33786abb66b1e60de6977d95872c9");
const v94Run = "gc-b6b-20261209T085827Z";
export const V94_PREVIOUS = Object.freeze({
  plan: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v94-reviewed.json", "cbe1c461ca95dc6546e85a422740be2f7a597d3bc3ab1eb3a0c3b6b4459c6c69"),
  review: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v94-independent-review.json", "a471de5b5319e41b985103d5b0c3ca1b148556c05d774fece6bd3182fcc82a7b"),
  controller: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T085827Z/controller-exit.json", "56f107511cf47784a8b54afb4bf2ce708e2e060f2c22aa646fd5b7b23e9a6359"),
  terminal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T085827Z/preview-terminal.json", "319c12dd98ccce3b0ca01421b0f0ecdab042fbd6744b646d2ed2ffc6cfaaed0e"),
  terminalManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T085827Z/PAYLOAD_MANIFEST.sha256", "b326bd5036d797b0028e703227527014b8f844c03c8d8afad78e63c7e9c62af7"),
  graphRefusal: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T085827Z/graph-refusal.json", "de4861813b3ece8a012ec5ce2afd884d9e7636601c105af0f0feaace3c4d47fc"),
  graphManifest: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T085827Z/GRAPH_REFUSAL.sha256", "c7c43c2abbcdfeb2bdbfbbc51a5f94a1ddab2d4970fafbb6b87fb7c4f4eb3634"),
  localQualification: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T084327Z/qualification.json", "28b50f8d7cfd645f7e3213d0ab35477ead721db0d40868650a08a54623c129a7"),
  browserObserver: ref("docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T084327Z/browser-observer.json", "b61ba4156ad2e890bd57079ebcdb3088bd83766be9e3c81d72f31a2dc382d88f"),
  closeout: ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v94-execution-closeout.json", "9f221c7c8e88513b973deb8a462cd1ffb3a8adab7f744a96c5643b0faf6e48bb"),
});
export const V94_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v94-admission-scope-proposal.json", "a0fdea3376e0668c526e07ab693467d3d18a916ef394ffff49681cc5e6af4d33");
export const V95_PREVIOUS = Object.freeze({
  "plan": {
    "path": "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v95-reviewed.json",
    "sha256": "d4cb662c1134c7d0e0bacf7a4102bc6f3badd8645df5dca228c25ba6306ea0dc"
  },
  "review": {
    "path": "docs/active/project/design/gc-stage-c-visual-workspace/242-bounded-B-prelaunch-v95-independent-review.json",
    "sha256": "8c593c7160eabf6a1ff04a04d6c4ad54a4fd66555a646b194e701d06d2be275e"
  },
  "controller": {
    "path": "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-controller-gc-b6b-20261209T093212Z/controller-exit.json",
    "sha256": "b7b5ba59981547a5a03fbc826eaf175abb012b50499cdd1c1637a1cca902a302"
  },
  "terminal": {
    "path": "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T093212Z/preview-terminal.json",
    "sha256": "bd31dda119c42672542bc32db468f78f846374d6957e2aa062359cca5de78c50"
  },
  "terminalManifest": {
    "path": "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-gc-b6b-20261209T093212Z/PAYLOAD_MANIFEST.sha256",
    "sha256": "039f945960aa69747e369a01cb485508a83e7011aea936cd968b31ee10e022b9"
  },
  "localQualification": {
    "path": "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T091712Z/qualification.json",
    "sha256": "4b204b4931365e88d4d0da9d64a7770a7c06eb9f8e1f6ce21f22007675eb274b"
  },
  "browserObserver": {
    "path": "docs/active/project/evidence/v3_media_companion/v3-completion/hpreview-standing-local-gc-b6b-20261209T091712Z/browser-observer.json",
    "sha256": "3fda6896ee4af51faf04bed5b1b6b1003406f1b020486eb46b690089d04ab866"
  },
  "closeout": {
    "path": "docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v95-execution-closeout.json",
    "sha256": "78d0fccb2eb71f11a54abc179db22aff50a3b653861ae5acc64d9cfae1059a86"
  }
});
export const V95_SCOPE = ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-after-v95-admission-scope-proposal.json", "4542ceb854dd2fdc7cdb6f41d7aa5eb37a9e84efb4b5c7c31c56468475bfd305");
const v96Run = "gc-b6b-20261209T114642Z";
const v96LocalRun = "gc-b6b-20261209T113042Z";
export const V96_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v96-reviewed.json`, "5a1e1c3174779b22e751f1ad044d41358164b73e6f233c497473b16c15cedb6b"),
  review: ref(`${design}/242-bounded-B-prelaunch-v96-independent-review.json`, "ad64323c7f98e7d6558ef3dc9f50a69868c5795fa2fda3958f5d98c73293d6a0"),
  controller: ref(`${evidence}/hpreview-controller-${v96Run}/controller-exit.json`, "e317959a1c54376b7550fab099ec830c83ef8a0395547c6ab83825e2b9ffb71d"),
  terminal: ref(`${evidence}/hpreview-${v96Run}/preview-terminal.json`, "e9313c87c8a75f531d668f55efdc681f0b88c0de2f3e0086e8fbfa59c7089a9d"),
  terminalManifest: ref(`${evidence}/hpreview-${v96Run}/PAYLOAD_MANIFEST.sha256`, "c073820bc3e75e392449984c7d1f4a97af8bf72b1e2cfab59fa1bb853a766426"),
  graphRefusal: ref(`${evidence}/hpreview-${v96Run}/graph-refusal.json`, "8d9bda24beed0e1f0e1a24e8134382bfb42c41060aef45a7bcada10a82d80886"),
  graphManifest: ref(`${evidence}/hpreview-${v96Run}/GRAPH_REFUSAL.sha256`, "5be4a8b5fe2584631c0e66e76b2cd9176e8e474e1bccf661698f13454e4e6e60"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v96LocalRun}/qualification.json`, "b9fa0214e094fd15d9abae4fc5baa31fc13a651cff8a32eca17bee20e755a283"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v96LocalRun}/browser-observer.json`, "32982586eea7be8266a91df4f7516c1ccc6d03dad92fc2f4e2c93b4d77c1ac96"),
  closeout: ref(`${design}/242-hpreview-v96-execution-closeout.json`, "84ba93247ae3a7a088c842597e059f7ce348796c0ea44c55b59dd74983ea66e4"),
});
export const V96_SCOPE = ref(`${design}/242-hpreview-after-v96-admission-scope-proposal.json`, "d0871e35d9bf4de2110263579c06d06d7e952f994bc4f2972fcc2c502c4462dc");
const V96_OFFLINE_CLOSEOUT = ref(`${design}/242-hpreview-post-v96-node-rows-offline-closeout.json`, "1d56033e2978af5fb6909f201a7f1746a3824bfad32bd08c6a013e51badb3fd8");
const v97Run = "gc-b6b-20261209T130616Z";
const v97LocalRun = "gc-b6b-20261209T125416Z";
export const V97_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v97-reviewed.json`, "a2776b306abc38521344d5f469b1921539bf873048aadb035fb970c261d01f93"),
  review: ref(`${design}/242-bounded-B-prelaunch-v97-independent-review.json`, "80e4f352b83f89a6f9fef2db87f7663fd5dbdf8001c71715a2633ca105b28629"),
  controller: ref(`${evidence}/hpreview-controller-${v97Run}/controller-exit.json`, "26ae99da05be28ae1a638893a4c92183f6aa06174e4163e9bdaed332bc3569e5"),
  terminal: ref(`${evidence}/hpreview-${v97Run}/preview-terminal.json`, "816778018d36d5adf1b11623fc1143a4f9b8ed7e1d268ee636cc0c56e6f063e7"),
  terminalManifest: ref(`${evidence}/hpreview-${v97Run}/PAYLOAD_MANIFEST.sha256`, "89e7412084c584d2b2e816486441dd598ab5ec7a4663c7d7b3f7467d23c802d7"),
  graphRefusal: ref(`${evidence}/hpreview-${v97Run}/graph-refusal.json`, "43b9ac063adf2462887f939409673d91290c0506719f2b638eb2d966a975caa1"),
  graphManifest: ref(`${evidence}/hpreview-${v97Run}/GRAPH_REFUSAL.sha256`, "d399ccdb0a8f5d1ecb62e6350aef744761281f76a55d6eac0ad770112e062904"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v97LocalRun}/qualification.json`, "e97321cd22a35aa83586d18f0d10336e45672386401b7d57d3360ab6c124e298"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v97LocalRun}/browser-observer.json`, "9748ed7b4134a462b08e33ae22c8afb2a77df2b34b34aa5f08370ecd99213e16"),
  closeout: ref(`${design}/242-hpreview-v97-execution-closeout.json`, "3008ec6371f6890a2b3b66094b53053fda4eff03b1d77373bd9a079562a2128c"),
});
export const V97_SCOPE = ref(`${design}/242-hpreview-after-v97-admission-scope-proposal.json`, "9c65989f79c8425e0e0ca7a3ab69495a6f54fcd528d0423b9f47d6474ab59037");
const v98Run = "gc-b6b-20261210T055113Z";
const v98LocalRun = "gc-b6b-20261210T053913Z";
export const V98_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v98-reviewed.json`, "1d1224dfb2e3a75f1165c193d3758ffe4e81097ad8bfa145c2ab578571aea7f3"),
  review: ref(`${design}/242-bounded-B-prelaunch-v98-independent-review.json`, "2c14aa72fe5b8494fb815727a01e3155a4177737be5948be3069e34e426a0d10"),
  controller: ref(`${evidence}/hpreview-controller-${v98Run}/controller-exit.json`, "1ded7976f2dc6a6fc6f7c6772d8170827baa91597bd314f3edcae7906e2eec83"),
  terminal: ref(`${evidence}/hpreview-${v98Run}/preview-terminal.json`, "b654a80310c48a59d9b2a453df48f4afddde1c8dad3086181ab30a913147c36d"),
  terminalManifest: ref(`${evidence}/hpreview-${v98Run}/PAYLOAD_MANIFEST.sha256`, "34a046b7f26ed490f05e6d010dffc1cdfc06375ba219d97dcd99a91ae886de04"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v98LocalRun}/qualification.json`, "f8a511f56c2c157854e992f85e99a784dd6b2e366b6b7974eb6e5126b21e84b9"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v98LocalRun}/browser-observer.json`, "6e674564b667005385ecee188fa9a359d042e8b5e5ed9219d3ae55926ae236e8"),
  closeout: ref(`${design}/242-hpreview-v98-execution-closeout.json`, "de988d45392e8450d6a0f8994fc2103f61c3e67c4f3c14ef698d31ce2435677a"),
});
export const V98_SCOPE = ref(`${design}/242-hpreview-post-v98-layout-offline-closeout.json`, "f420b4fb5a8398e84b43c2504908ced355cffeb3f428a413e146049239635548");
const layoutTest = "scripts/stage_b_b5_3/test/human_preview.node-test.mjs";
const layoutHarness = "scripts/stage_b_b5_3/lib/human_preview.mjs";
export const isV98Successor = operation => operation?.standingAttempt?.ordinal === 35;
const v99Run = "gc-b6b-20261210T063227Z";
const v99LocalRun = "gc-b6b-20261210T062627Z";
export const V99_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v99-reviewed.json`, "f6a33104964eeef1290fa6bd14b7f7c4a48534e813ee7c0e0a7bd8cb5cd91aba"),
  review: ref(`${design}/242-bounded-B-prelaunch-v99-independent-review.json`, "dec88509fdf88dda42ef74e33ccb15ad72ec43461e148bd65e8a30196b94f512"),
  controller: ref(`${evidence}/hpreview-controller-${v99Run}/controller-exit.json`, "4c50b39d4bc7696c37fb3a77ade36e27674201676f419409f264aace4f5c8447"),
  terminal: ref(`${evidence}/hpreview-${v99Run}/preview-terminal.json`, "e86da1bddbef76987e74ee3819e5169b00454b8be03c79dcd73414c5293acd9a"),
  terminalManifest: ref(`${evidence}/hpreview-${v99Run}/PAYLOAD_MANIFEST.sha256`, "c289ddac40999acc9ee83455ca1a4338bcf51cb06d4291a06b5c84be7146a955"),
  graphRefusal: ref(`${evidence}/hpreview-${v99Run}/graph-refusal.json`, "7edb627beff6b2b2fd44b596376c14cc070eb52942be43d820b816848c28a896"),
  graphManifest: ref(`${evidence}/hpreview-${v99Run}/GRAPH_REFUSAL.sha256`, "2d89f34b8ad0d4d62bc51e0a39a6534b75f65d0422d9200143f9c10cd6f72c83"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v99LocalRun}/qualification.json`, "6b76b6a7e59698e411726705763ccb6d16ed74a45893d954abb353807da4355a"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v99LocalRun}/browser-observer.json`, "d1e3368f8c4f477c2601906ca7a51b7ba612a237a54c2788c93c40742a86bca0"),
  closeout: ref(`${design}/242-hpreview-v99-execution-closeout.json`, "3e6a2e02c8a1bead953235ccf6eb683c4b9c7ba5caeb53d9eda813788756fb99"),
});
export const V99_SCOPE = ref(`${design}/242-hpreview-post-v99-conditional-approval.json`, "aee3655701d60c43549ffec3ee0aa7fa16b7cc75babf94e20a358bab539ee8e6");
export const isV99Successor = operation => operation?.standingAttempt?.ordinal === 36;
const v100Run = "gc-b6b-20261210T085210Z";
const v100LocalRun = "gc-b6b-20261210T084450Z";
export const V100_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v100-reviewed.json`, "d01cf8b8d26320ba26d01147bcaa994b5b87d128ec1f558d3887d9a216d1973b"),
  review: ref(`${design}/242-bounded-B-prelaunch-v100-independent-review.json`, "93fd2d2bc50e02040192afbe6c95e8d56b79823e935f8ec58ce15539811a3232"),
  controller: ref(`${evidence}/hpreview-controller-${v100Run}/controller-exit.json`, "23c241678356da35a7411dcc5e8adc320008396423a0d9a70e973be5aa33ba53"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v100LocalRun}/qualification.json`, "bd1aae30c9205e3aa1d052ac840cc0765e67418358d114721cda20d0c8696ec0"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v100LocalRun}/browser-observer.json`, "27032d003d47473bc29e2cf1c89a9d9cb9f25c11ca2d43e47b5702ab557d3845"),
  closeout: ref(`${design}/242-hpreview-v100-execution-closeout.json`, "f40590e816384118bca14af9c805b1be35c8bd45dceb89fb6dd3a9ffbd8b3135"),
});
export const V100_SCOPE = ref(`${design}/242-hpreview-post-v100-conditional-approval.json`, "3bf4a193a1d63723bef69bb7af7b321ebeeb631038f6349e248e75c80863a0a5");
export const V100_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v101-execution-pin-proof.json`;
export const V100_REVIEW_ONLY_TEST = "services/local-runtime/tests/test_v3_concept_graph_scoped_wire.py";
export const isV100Successor = operation => operation?.standingAttempt?.ordinal === 37;
const v101Run = "gc-b6b-20261210T093139Z";
const v101LocalRun = "gc-b6b-20261210T092519Z";
export const V101_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v101-reviewed.json`, "993bbc3c66ed17356cb1216d885753b7c6702307748f25a8bc65a592da86f2db"),
  review: ref(`${design}/242-bounded-B-prelaunch-v101-independent-review.json`, "1b797632eec5b7fd7767a5579e784e1df0eef68efa079aa6b60827cb2fd6aff5"),
  controller: ref(`${evidence}/hpreview-controller-${v101Run}/controller-exit.json`, "3d2267c52fb28b984a70ce9eb2b559f755ec30199d6bd07a3caaa3cd21c088ea"),
  terminalManifest: ref(`${evidence}/hpreview-${v101Run}/PAYLOAD_MANIFEST.sha256`, "2aec2893c9c18fd7179be0d67cf95f284fa98b74556e3618d039c0780b2a0f1f"),
  terminal: ref(`${evidence}/hpreview-${v101Run}/preview-terminal.json`, "ea565f3b489624eec1b4fccb5ede38d6618e3fc0d6e31de273fdd61673e48772"),
  closeout: ref(`${design}/242-hpreview-v101-execution-closeout.json`, "09b178e86441ddcb8ed53416c91c77cb95896009c224d275fb7be9888f87cfe7"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v101LocalRun}/qualification.json`, "47ec7c690748c199aee72de90d3c73e6274f9d2f92e8b0f8320aee2bfe3643bb"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v101LocalRun}/browser-observer.json`, "4846c92cc707c6fdd5b413ca68ea4ba36c11a5ea98cf30006f5e3b897babd72e"),
});
export const V101_SCOPE = ref(`${design}/242-hpreview-post-v101-conditional-approval.json`, "a2389710cdc891155b0223a8e281d80042b31925d54ca313d9993f883901891f");
const V101_OFFLINE_RESULT = ref(`${design}/242-hpreview-post-v101-offline-result.json`, "fc151352fa1a7f6ee674e3775b6c9cf711c568a5f3e829ce86f039159b31768f");
export const V101_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v102-execution-pin-proof.json`;
export const V101_CONTROL_KEYS = Object.freeze(["postV101ConditionalApproval", "postV101OfflineResult",
  "v101PreviewCloseout", "v99StrictQualification", "v101SnapshotPinProof"]);
export const isV101Successor = operation => operation?.standingAttempt?.ordinal === 38;
const v102Run = "gc-b6b-20261210T105215Z";
const v102LocalRun = "gc-b6b-20261210T104555Z";
export const V102_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v102-reviewed.json`, "ae8332c07b1fd1680290e3f3e03a2eb319ee81b8d2aab4473589ab8bbb86f321"),
  review: ref(`${design}/242-bounded-B-prelaunch-v102-independent-review.json`, "5531f70957786e5fb69c251fab90756c1048386d696a9fd075bfd8e91e778fc5"),
  controller: ref(`${evidence}/hpreview-controller-${v102Run}/controller-exit.json`, "b50adfad929ae5a3e66273f75f6e010a497cef5d557b700855e33ab67ebb77bb"),
  terminal: ref(`${evidence}/hpreview-${v102Run}/preview-terminal.json`, "61225462aedff209ccb2073455edd5b04caa975ed7a591ab9a1658be9c86a69d"),
  terminalManifest: ref(`${evidence}/hpreview-${v102Run}/PAYLOAD_MANIFEST.sha256`, "b7e4fcf5f68582dbddb61e09d29163c5b536cec552fb56c4f35fdb300ac83b8e"),
  cancellationObservation: ref(`${evidence}/hpreview-${v102Run}/cancellation-observation.json`, "60e93bec30bd723880c1736829ae725b921f32a91d879968e10e4e397f963233"),
  cancellationManifest: ref(`${evidence}/hpreview-${v102Run}/CANCELLATION_OBSERVATION.sha256`, "80a392f4908eda829b8ea311bbbf4fff3945c1b9eb8f35a1e2f1438977c20d3e"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v102LocalRun}/qualification.json`, "375cd51b369f4f319201631a9614b80655c0938a9211a1cb6c586218667dfe5f"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v102LocalRun}/browser-observer.json`, "a6aae2288a9ffec049ebbdb2f96efe55d9a80fa40ae7dbded177cd18d6087549"),
  closeout: ref(`${design}/242-hpreview-v102-execution-closeout.json`, "950d5ac3f631ef4d432225ad883c8e15b80333bf981195e2219c039fce6f7eee"),
});
const V102_BUILD_REVIEW = ref(`${design}/242-hpreview-v102-build-review.json`, "f14605d8134dd02027282a315225474a8832a65e5bfac90419fe5272d28786c9");
export const V102_SCOPE = ref(`${design}/242-hpreview-post-v102-observed-approval.json`, "de33ac7be75111e5e847e4802641193e074000a3d576984fee3f024cf4247e56");
export const V102_CAUSAL_RESULT = ref(`${design}/242-hpreview-post-v102-causal-result.json`, "c831fcee9b4a8f2e023f18c9c648e1fcc848181deb2574a0f0f1ccaa6323966d");
export const V102_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v103-execution-pin-proof.json`;
export const V102_CONTROL_KEYS = Object.freeze(["postV102ObservedApproval", "postV102CausalResult",
  "v102PreviewCloseout", "v99StrictQualification", "v102SnapshotPinProof"]);
export const isV102Successor = operation => operation?.standingAttempt?.ordinal === 39;
const v103Run = "gc-b6b-20261211T035404Z";
const v103LocalRun = "gc-b6b-20261211T034744Z";
export const V103_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v103-reviewed.json`, "b4fb80eeb05d019639467e72ae45c07c96104c8d4d06f4486e0756e2589bf109"),
  review: ref(`${design}/242-bounded-B-prelaunch-v103-independent-review.json`, "36559130f039d8c92accd6174cae35f0da8728e198544d7c9f2b38ba3efa17f5"),
  controller: ref(`${evidence}/hpreview-controller-${v103Run}/controller-exit.json`, "17c98eaf651b26ec6916564c505cc5429851bb070c80abbca0a4ae578bba0c58"),
  terminal: ref(`${evidence}/hpreview-${v103Run}/preview-terminal.json`, "2bfd1ec84bf0d161a9c5e6a813a7a0f15e093c47c466b3ef60ce83452db5433f"),
  terminalManifest: ref(`${evidence}/hpreview-${v103Run}/PAYLOAD_MANIFEST.sha256`, "0ed775be3bb35134af138f3e2a8f9ca48b34735b7f9342483d99dc375ac77a41"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v103LocalRun}/qualification.json`, "92201111d59dfc13294b7d918b82417cdc3b5bbaf37201104b84bfa12cf775ad"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v103LocalRun}/browser-observer.json`, "632f9e717147fdcd10a38c9db5fcfb3854de39b20218832d5af2aba0d9852942"),
  closeout: ref(`${design}/242-hpreview-v103-execution-closeout.json`, "3a6a06dadfd7bd991dae2effada7ecec33f0a9ed6251a8d2cb645e9ff8522c9e"),
});
const V103_BUILD_REVIEW = ref(`${design}/242-hpreview-v103-build-review.json`, "8ebbe82a9846422296043b7d1d978223cc6c98c7d398837ca2db24e09c2d15d4");
const V103_OFFLINE_RESULT = ref(`${design}/242-hpreview-post-v103-secondary-offline-result.json`, "77c7505ce478f1b670b026dd3ac756a1fdc4d21da49deb600f09ae4c9b29e022");
export const V103_SCOPE = ref(`${design}/242-hpreview-post-v103-admission-approval.json`, "88b8894ed82c67f33d6ebda6d7d6ff252cedf3f1dfcc1405bd3401c4183fb8f2");
export const V103_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v104-execution-pin-proof.json`;
export const V103_CONTROL_KEYS = Object.freeze(["v103PreviewCloseout", "postV103SecondaryOfflineResult",
  "postV103AdmissionApproval", "v99StrictQualification", "v103SnapshotPinProof"]);
export const isV103Successor = operation => operation?.standingAttempt?.ordinal === 40;
const v104Run = "gc-b6b-20261211T045932Z";
const v104LocalRun = "gc-b6b-20261211T045312Z";
export const V104_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v104-reviewed.json`, "e2b8f22409981ef1aec27b081ebaf828bca536f0b3b472d6fd8acebe48f38259"),
  review: ref(`${design}/242-bounded-B-prelaunch-v104-independent-review.json`, "f4296934de2b16331c7d9827b63fece3d1dd69a035b4c8e6eeae823e7a35f951"),
  controller: ref(`${evidence}/hpreview-controller-${v104Run}/controller-exit.json`, "e6aba1688cbccb9e148b503a95feca01a10183a0e30da61199438e30fb8faaa5"),
  terminal: ref(`${evidence}/hpreview-${v104Run}/preview-terminal.json`, "d4a2728f7a75df0835a4720bbf576f23ce89ecf63adc0e6f01ed0d60a68cfdde"),
  terminalManifest: ref(`${evidence}/hpreview-${v104Run}/PAYLOAD_MANIFEST.sha256`, "3aa9bbb9f0f039291b03abe7adaff6f5d7b585d27bc25c95b108126c9e13db52"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v104LocalRun}/qualification.json`, "5bb5b3aa6b357240c77c1c7059f9bc70d2a1fe1dd93b9e9775621ba0b9b234de"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v104LocalRun}/browser-observer.json`, "9dca341c296b6c674b38ac502c48ff3d016ab1e9c8eb0518f43ceeb589db2310"),
  closeout: ref(`${design}/242-hpreview-v104-execution-closeout.json`, "702294e930fbe4392f6deded6582390842771b34c3c6119d5826ed5c0c9b43c9"),
});
const V104_BUILD_REVIEW = ref(`${design}/242-hpreview-v104-build-review-r2.json`, "6a9fc253b92ce2804a999b99e331b2874c9e591798f93e55d1b1cf4bc1836332");
const V104_ADMISSION = ref(`${design}/242-hpreview-v104-execution-intent-r2.json`, "3037195de30171929a09e61fd45ec34c231a5a7b96dd7a3dd4bc5b4da44839be");
export const V104_OFFLINE_RESULT = ref(`${design}/242-hpreview-post-v104-qualification-offline-result.json`, "d644b66f55e3999bd3b67895e9669f33fa9e2cec3f553d2d04892a6a6f28277f");
export const V104_SCOPE = ref(`${design}/242-hpreview-post-v104-admission-approval.json`, "f73f4958618423c7a3de9191f15dbea3f5c6ab4a1b189d7da9f873af7578ea2a");
export const V104_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v105-execution-pin-proof.json`;
export const V104_CONTROL_KEYS = Object.freeze(["v104PreviewCloseout", "postV104QualificationOfflineResult",
  "postV104AdmissionApproval", "v99StrictQualification", "v104SnapshotPinProof"]);
export const isV104Successor = operation => operation?.standingAttempt?.ordinal === 41;
export const V105_PREVIOUS = V104_PREVIOUS;
export const V105_SCOPE = ref(`${design}/242-hpreview-post-v105-admission-approval.json`, "4e665e89c0db1bfcf764baf1481e2a620037c64e9232522acff4a38023503b38");
export const V105_CLOSEOUT = ref(`${design}/242-hpreview-v105-local-only-closeout.json`, "998e5025210f47c01e8b2af5eb1e0fb70566544c5ea24fa1e7a5c745a18c2744");
const V105_BUILD_REVIEW = ref(`${design}/242-hpreview-v105-build-review.json`, "9261a4c88c9478d548eac11870760bd2c248c4a8d66ebb6ede64f5da0afc548c");
const V105_ADMISSION = ref(`${design}/242-hpreview-v105-execution-intent.json`, "64337de970607550ced3a73ae70f548d53526cf601e658b8cb53e6e6ca45e446");
export const V105_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v106-execution-pin-proof.json`;
export const V105_CONTROL_KEYS = Object.freeze([...V104_CONTROL_KEYS, "v105LocalOnlyCloseout",
  "postV105AdmissionApproval", "v105SnapshotPinProof"]);
export const isV105Successor = operation => operation?.standingAttempt?.ordinal === 42;
const v106Run = "gc-b6b-20261211T070852Z";
const v106LocalRun = "gc-b6b-20261211T065932Z";
export const V106_CLOSEOUT = ref(`${design}/242-hpreview-v106-execution-closeout.json`, "ba68d5846c20720ffaf873c4c89afbdcfbb731ebc1ed2f51c293a8cea0579f4a");
export const V106_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v106-reviewed.json`, "1d4cbbb2c153e4ec5888d564e39058f7854c0d4ec81f3c1b8069d3e32648dd95"),
  review: ref(`${design}/242-bounded-B-prelaunch-v106-independent-review.json`, "fb100052b3f658ab21ae4190b49b7ae2597450007c47119167ce1c3ffe1bab51"),
  controller: ref(`${evidence}/hpreview-controller-${v106Run}/controller-exit.json`, "39b2149f84e4bf6d7aa5689d9bdb7d313ec15be64a94ac51c650d0abdf8a5f8e"),
  terminal: ref(`${evidence}/hpreview-${v106Run}/preview-terminal.json`, "3949e4fe6d2837bb8e809fb81328e0ace10f5e0b0866dd1ff2c2aac30c02a476"),
  terminalManifest: ref(`${evidence}/hpreview-${v106Run}/PAYLOAD_MANIFEST.sha256`, "6beb7dc34e51675b29ec4d15398710d1845406226ba7a58d04232754bd88770b"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v106LocalRun}/qualification.json`, "e5d80c97c603de92c040dc574e3c540a5e97b1c2f0e822dbf399a2b5fc8821c2"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v106LocalRun}/browser-observer.json`, "0ce7f2f104782180fdc81a67205d0af9decf9d5c039d627664c25e7255e664e6"),
  closeout: V106_CLOSEOUT,
});
const V106_BUILD_REVIEW = ref(`${design}/242-hpreview-v106-build-review.json`, "a291973c91365af0b88ae9c72ec92cad5272578cda9b39251ab1a83817f00e31");
const V106_ADMISSION = ref(`${design}/242-hpreview-v106-execution-intent.json`, "9065f021d606fa174754e5e566ed046a94f4de5d4d65c39a58c824a79ac78ba1");
export const V106_ENDPOINT_APPROVAL = ref(`${design}/242-hpreview-post-v106-endpoint-approval.json`, "ca5c293ffff70d856f4663fbf2703de8bb0fae9ccac8818237f9190bb8dcc692");
const v107PromptSha256 = "58d50ba810e704c54230f8fccf879aa80d47a20f075cd3f758f24eeffec59b4a";
const v107ReviewOnlyTestSha256 = "a7df49f07adaaa2c25a0d6f0b0fd3240376ec51771286d30b6bb21df8d773fce";
export const V106_SCOPE = ref(`${design}/242-hpreview-post-v106-admission-approval.json`, "2fc8fb4c614b03737e84feda6beeae7d4658aca1409d6009643c24a39634c5e8");
export const V106_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v107-execution-pin-proof.json`;
export const V106_CONTROL_KEYS = Object.freeze(["v106PreviewCloseout", "postV106AdmissionApproval",
  "v99StrictQualification", "v107StrictQualification", "v106SnapshotPinProof"]);
export const isV106Successor = operation => operation?.standingAttempt?.ordinal === 43;
const v107Run = "gc-b6b-20261211T075930Z";
const v107LocalRun = "gc-b6b-20261211T075010Z";
export const V107_CLOSEOUT = ref(`${design}/242-hpreview-v107-execution-closeout.json`, "270bc478a26b8030ca459a503659a28a59fc50779518d8e7f89809a1201caafc");
export const V107_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v107-reviewed.json`, "30973eba2105ee2b806cd18f1efb7d50321d5c18cfc4befabbbd83fba10e682e"),
  review: ref(`${design}/242-bounded-B-prelaunch-v107-independent-review.json`, "dcda13eb93803454770d02426a87c620770cad828095cc61b92f5a7441759300"),
  controller: ref(`${evidence}/hpreview-controller-${v107Run}/controller-exit.json`, "5a8c0901d3108d6796a992c1c076d77a0822ef8c2a1b8536c688509996978a3f"),
  terminal: ref(`${evidence}/hpreview-${v107Run}/preview-terminal.json`, "deb7a0ec49aaa79d516b8437da2e585a120b1e6a3f8004c55856041beb3f1066"),
  terminalManifest: ref(`${evidence}/hpreview-${v107Run}/PAYLOAD_MANIFEST.sha256`, "cef562696b5f6c38cd2b33165f0e8c0109d7ad2a6177e738fda92a75d89f57d4"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v107LocalRun}/qualification.json`, "a43e8ca959c6ab25f306aadd81eedf7d1661798621d6a66f7ddb6ee30c1e266e"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v107LocalRun}/browser-observer.json`, "399d3ec58ba224734585967d97c69540825b3227b677379e2fca12d78673d5cf"),
  closeout: V107_CLOSEOUT,
});
const V107_ADMISSION = ref(`${design}/242-hpreview-v107-execution-intent.json`, "a0a9b93fcfc8ca4694fa93b81fe11c4e0a68984a5890e2c76b51baa2a4f9bf9f");
const V107_BUILD_REVIEW = ref(`${design}/242-hpreview-v107-build-review.json`, "cfc535832e4cf668245ec8157bf611120c84813da971cacb324836c695d95d58");
export const V107_REQUEST = ref(`${design}/242-hpreview-post-v107-combined-admission-request.md`, "30720dd3404443f112d027ccbf7974d2935187286ecb720e8d3650805db46871");
export const V107_SCOPE_PATH = `${design}/242-hpreview-post-v107-combined-approval.json`;
export const V107_SCOPE = ref(V107_SCOPE_PATH, "0843544c751d77a789729d96f107edd96c031efc6b2b4b3781a11490c7634b1b");
export const V107_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v108-execution-pin-proof.json`;
export const V107_STATIC_ADMISSION_PATH = `${design}/242-hpreview-v108-dual-static-admission.json`;
export const V107_CONTROL_KEYS = Object.freeze(["v107PreviewCloseout", "postV107AdmissionApproval",
  "v107StrictQualification", "v107SnapshotPinProof"]);
export const isV107Successor = operation => operation?.standingAttempt?.ordinal === 44;
const v108Run = "gc-b6b-20261211T114235Z";
const v108LocalRun = "gc-b6b-20261211T113315Z";
export const V108_CLOSEOUT = ref(`${design}/242-hpreview-v108-execution-closeout.json`, "2733c78981a702378b4482457ebc0384be3a3c005e19d62cee40fd903a24f4f5");
export const V108_PREVIOUS = Object.freeze({
  plan: ref(`${design}/242-bounded-B-prelaunch-v108-reviewed.json`, "4b6d6b63167ea72ab868b3d0ad68badb7ccceae4a19f58398cb9e1726cca095f"),
  review: ref(`${design}/242-bounded-B-prelaunch-v108-independent-review.json`, "53bcba90f24cd4fef741925fbf06efbdbf7d5363060e1b29ccc4bf8756a84f39"),
  controller: ref(`${evidence}/hpreview-controller-${v108Run}/controller-exit.json`, "521c878d2950005b724f3ea3d0023b65babfc268c4820ca7f1c5fd66bc041064"),
  terminal: ref(`${evidence}/hpreview-${v108Run}/preview-terminal.json`, "8ea59f403af5a23cfca263d7a60a740548eb7d3af3c5f62f2db8cf415e52067d"),
  terminalManifest: ref(`${evidence}/hpreview-${v108Run}/PAYLOAD_MANIFEST.sha256`, "372636314a2acfeeedcc86c0c27de054464768d6d2cd29f0b2575f8142749242"),
  localQualification: ref(`${evidence}/hpreview-standing-local-${v108LocalRun}/qualification.json`, "053f36ed204ab62e1c944d3836b7d5c9f685012b6ac1052a84749fc404c977ed"),
  browserObserver: ref(`${evidence}/hpreview-standing-local-${v108LocalRun}/browser-observer.json`, "d73036e0346be4d913d6b7a2bf5ae6281d07af31496ee13f5927be0c0be36e06"),
  closeout: V108_CLOSEOUT,
});
const V108_ADMISSION = ref(`${design}/242-hpreview-v108-execution-intent.json`, "421f20d72bde87dea1606a0d0e15138965702d36feb9bf78ea7106f915f89fd6");
const V108_BUILD_REVIEW = ref(`${design}/242-hpreview-v108-build-review.json`, "38096fe8f732b519ae8ba31a6ed24e138c45820074ff50a6186bb6f7e0c68887");
export const V108_REQUEST = ref(`${design}/242-hpreview-post-v108-combined-admission-request.md`, "038b4fa3a89d052f912dd68ac57e0d0b1493bafb13069df42424ed2e21ca12bc");
export const V108_SCOPE_PATH = `${design}/242-hpreview-post-v108-combined-approval.json`;
export const V108_SCOPE = ref(V108_SCOPE_PATH, "303398a59db70da1b37b33d0bdd39048436037b71a5c5155d71fb59dab415f30");
export const V108_OPERATOR_ROLE = "Navia-ClaudeCode主控";
export const V108_OPERATOR_MIGRATION = ref(`${design}/242-hpreview-post-v108-operator-role-migration.json`, "6995f55b74ea8b4f78bc665fe428d8a9f353a09ba7517254332614440d807f7a");
export const V108_FROZEN_USER_AUTHORIZATIONS = Object.freeze([
  "docs/active/project/design/v3-standing-acceptance-authorization-2026-12-13.json",
  "docs/active/project/design/v3-order6-five-additional-diagnostics-2026-12-13.json",
  "docs/active/project/design/v3-order6-ten-further-diagnostics-2026-12-13.json",
]);
export const V108_OPERATOR_MIGRATION_REVIEW = ref(`${design}/242-hpreview-post-v108-operator-role-migration-scope-review.json`, "ebe3b8972d494ef5e47a9930d03321481d07284d5f63300cb22a3aa9101ef8d1");
export const V108_SNAPSHOT_PIN_PROOF_PATH = `${design}/242-hpreview-v109-execution-pin-proof.json`;
export const V108_STATIC_ADMISSION_PATH = `${design}/242-hpreview-v109-dual-static-admission.json`;
export const V108_CONTROL_KEYS = Object.freeze(["v108PreviewCloseout", "postV108AdmissionApproval",
  "postV108OperatorRoleMigration", "postV108OperatorRoleMigrationReview", "v108StrictQualification",
  "v108SnapshotPinProof"]);
// Two source files were changed by the already closed order-6 supplement line and
// are pinned byte-for-byte by that line's plan record. This package inherits them
// as-is: it neither rewrites them nor claims them as its own reviewed changes.
export const V108_INHERITED_SOURCE_PLAN = ref(`${design}/242-hpreview-order6-supplement-03-live-plan.json`,
  "e3c04605a6e2d3530b614b966b2634101d515471ec2f9cd754c36dbb21969cd3");
export const V108_INHERITED_SOURCE_PATHS = Object.freeze([
  "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py",
  "scripts/stage_b_b5_3/lib/extension_fixture.mjs",
]);
export const V108_ALLOWED_HARNESS_FILES = Object.freeze([
  "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs",
  "scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
  "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
]);
export const isV108Successor = operation => operation?.standingAttempt?.ordinal === 45;
export const V99_STRICT_SOURCE = "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph.py";
export const V99_STRICT_REVIEWED_OWNERS = Object.freeze([V99_STRICT_SOURCE,
  "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs", "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs"]);
const V97_SYNTHETIC_QUALIFICATION = ref(`${evidence}/hpreview-post-v97-deepseek-synthetic-20261209T142819Z/qualification.json`,
  "9d6cd68fedd4ca1aa596106dcf896da5dc93f84af9857bbfd4bda8c21bde8020");
export const V79_SUCCESSOR_OWNER = "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs";
export const isV79Successor = operation => operation?.standingAttempt?.ordinal === 16;
export const isV80Successor = operation => operation?.standingAttempt?.ordinal === 17;
export const isV81Successor = operation => operation?.standingAttempt?.ordinal === 18;
export const isV82Successor = operation => operation?.standingAttempt?.ordinal === 19;
export const isV83Successor = operation => operation?.standingAttempt?.ordinal === 20;
export const isV84Successor = operation => operation?.standingAttempt?.ordinal === 21;
export const isV85Successor = operation => operation?.standingAttempt?.ordinal === 22;
export const isV86Successor = operation => operation?.standingAttempt?.ordinal === 23;
export const isV87Successor = operation => operation?.standingAttempt?.ordinal === 24;
export const isV88Successor = operation => operation?.standingAttempt?.ordinal === 25;
export const isV89Successor = operation => operation?.standingAttempt?.ordinal === 26;
export const isV90Successor = operation => operation?.standingAttempt?.ordinal === 27;
export const isV91Successor = operation => operation?.standingAttempt?.ordinal === 28;
export const isV92Successor = operation => operation?.standingAttempt?.ordinal === 29;
export const isV93Successor = operation => operation?.standingAttempt?.ordinal === 30;
export const isV94Successor = operation => operation?.standingAttempt?.ordinal === 31;
export const isV95Successor = operation => operation?.standingAttempt?.ordinal === 32;
export const isV96Successor = operation => operation?.standingAttempt?.ordinal === 33;
export const isV97Successor = operation => operation?.standingAttempt?.ordinal === 34;
export const isMountedStandingSuccessor = operation => [16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32, 33, 34, 35, 36, 37, 38, 39].includes(operation?.standingAttempt?.ordinal)
  || isV103Successor(operation) || isV104Successor(operation) || isV105Successor(operation) || isV106Successor(operation) || isV107Successor(operation) || isV108Successor(operation);
export const mountedStandingPrevious = operation => isV108Successor(operation) ? V108_PREVIOUS
  : isV107Successor(operation) ? V107_PREVIOUS
  : isV106Successor(operation) ? V106_PREVIOUS
  : isV105Successor(operation) ? V105_PREVIOUS
  : isV104Successor(operation) ? V104_PREVIOUS
  : isV103Successor(operation) ? V103_PREVIOUS
  : isV102Successor(operation) ? V102_PREVIOUS
  : isV101Successor(operation) ? V101_PREVIOUS : isV100Successor(operation) ? V100_PREVIOUS : isV99Successor(operation) ? V99_PREVIOUS : isV98Successor(operation) ? V98_PREVIOUS : isV97Successor(operation) ? V97_PREVIOUS : isV96Successor(operation) ? V96_PREVIOUS : isV95Successor(operation) ? V95_PREVIOUS : isV94Successor(operation) ? V94_PREVIOUS : isV93Successor(operation) ? V93_PREVIOUS : isV92Successor(operation) ? V92_PREVIOUS : isV91Successor(operation) ? V91_PREVIOUS : isV90Successor(operation) ? V90_PREVIOUS : isV89Successor(operation) ? V89_PREVIOUS : isV88Successor(operation) ? V88_PREVIOUS : isV87Successor(operation) ? V87_PREVIOUS : isV86Successor(operation) ? V86_PREVIOUS : isV85Successor(operation) ? V85_PREVIOUS : isV84Successor(operation) ? V84_PREVIOUS : isV83Successor(operation) ? V83_PREVIOUS : isV82Successor(operation) ? V82_PREVIOUS : isV81Successor(operation) ? V81_PREVIOUS
  : isV80Successor(operation) ? V80_PREVIOUS : V79_PREVIOUS;
export const V84_LARGE_REVIEWED_SOURCES = Object.freeze([
  V79_SUCCESSOR_OWNER,
  "apps/chrome-extension/src/modules/media_companion/product/ComprehensionViews.tsx",
  "scripts/stage_b_b5_3/lib/human_preview.mjs",
  "scripts/stage_b_b5_3/test/human_preview.node-test.mjs",
]);
export const V80_LARGE_REVIEWED_SOURCES = Object.freeze([
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
  "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
  "scripts/stage_b_b5_3/test/real_branches.node-test.mjs",
  "scripts/stage_b_b5_3/run_one_bvid.mjs",
  "scripts/verify_v3_execution_control.py",
  "scripts/test_verify_v3_execution_control.py",
]);
// The ordinal-45 successor registration grew two pinned review sources past
// the legacy 64 KiB read cap. The legacy standing-local gates still read
// exactly those two pins by path, so the cap is raised for exactly those two
// paths and for no other path.
export const V109_REVIEWED_TEST_SOURCE_CAPS = new Map([
  ["scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs", 256 * 1024],
  ["scripts/tests/test_verify_v3_stage_packet.py", 256 * 1024],
]);
const hash = bytes => createHash("sha256").update(bytes).digest("hex");
const digest = value => typeof value === "string" && /^[0-9a-f]{64}$/.test(value);
const exact = (value, keys) => value && typeof value === "object" && !Array.isArray(value)
  && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
const reference = value => exact(value, ["path", "sha256"]) && typeof value.path === "string" && digest(value.sha256);
const utc = value => {
  const ms = typeof value === "string" ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms)) return NaN;
  const iso = new Date(ms).toISOString();
  return value === iso || value === iso.replace(".000Z", "Z") ? ms : NaN;
};

function readExact(read, binding) {
  if (!reference(binding)) throw new Error("Invalid successor reference");
  const bytes = read(binding);
  if (!Buffer.isBuffer(bytes) || hash(bytes) !== binding.sha256) throw new Error("Successor byte mismatch");
  return parseStrictJson(bytes);
}

export function readClosedV79PreviewBasis(closeout, read) {
  try {
    if (closeout?.status !== "closed_consumed_preview_seek_no_go" || closeout.runId !== oldRun
        || closeout.authorizationId !== oldAuthorization || !equal(closeout.plan, V79_PREVIOUS.plan)
        || !equal(closeout.previewTerminal, V79_PREVIOUS.terminal) || !equal(closeout.controllerReceipt, V79_PREVIOUS.controller)
        || !equal(closeout.ledger, { totalSlot: 4, dualEffectSlot: 2, localConsumed: 2, dualConsumed: 2 })
        || closeout.primaryFailure !== "B6_PREVIEW_SEEK_BLOCKED" || closeout.underlyingSeekFailure !== "unknown"
        || !["mappingAndSourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "rootAbsent", "hostMountAbsent"]
          .every(key => closeout[key] === true)
        || !["order6Started", "desktopReportPublished", "retryUnchangedAllowed", "stagePass", "requestTotalsKnown"]
          .every(key => closeout[key] === false) || closeout.providerCallsRecorded !== 3) return null;
    const plan = readExact(read, V79_PREVIOUS.plan);
    const terminal = readExact(read, V79_PREVIOUS.terminal);
    const controller = readExact(read, V79_PREVIOUS.controller);
    const prior = plan.previewOperation;
    const oldLocal = readExact(read, prior.browserQualification.plan);
    if (prior.runId !== oldRun || prior.authorizationId !== oldAuthorization
        || prior.standingAttempt?.ordinal !== 15 || prior.authoritySpend?.slot !== 4 || prior.authoritySpend.effectSlot !== 2
        || ![terminal, controller].every(row => row.runId === oldRun && row.planSha256 === V79_PREVIOUS.plan.sha256)
        || terminal.authorizationId !== oldAuthorization || terminal.operationSucceeded !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.sources?.[0]?.failureCode !== "B6_PREVIEW_SEEK_BLOCKED" || terminal.actionLedger?.sourceAttempt !== 1
        || terminal.sources?.[1]?.attemptCount !== null || terminal.sources?.[1]?.requestCount !== null
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || closeout.finishedAtUtc !== controller.finishedAtUtc || !(utc(terminal.finishedAtUtc) <= utc(controller.finishedAtUtc))) return null;
    return { prior, oldLocal, preparedAtMs: utc(plan.atUtc), finishedAtMs: utc(controller.finishedAtUtc) };
  } catch { return null; }
}

export function readClosedV80PreviewBasis(closeout, read) {
  return readClosedConsumedPreflightBasis(closeout, read, {
    previous: V80_PREVIOUS, runId: v80Run, authorizationId: v80Authorization,
    priorProfile: isV79Successor, failedCheckIds: ["preflight.unhandled"],
  });
}

export function readClosedV81PreviewBasis(closeout, read) {
  const basis = readClosedConsumedPreflightBasis(closeout, read, {
    previous: V81_PREVIOUS, runId: v81Run, authorizationId: v81Authorization,
    priorProfile: isV80Successor,
    failedCheckIds: ["preflight.factsReceiverTimeout", "preflight.factsSenderSendFailed"],
  });
  if (!basis) return null;
  const { prior, oldLocal, localReceipt, finishedAtMs } = basis;
  return utc(localReceipt.startedAtUtc) < utc(localReceipt.finishedAtUtc)
    && localReceipt.ownedRootRemoved === true && localReceipt.namespaceExited === true
    && localReceipt.browserClosed === true && localReceipt.scratchRemoved === true
    && localReceipt.envelopeSha256 === prior.authoritySpend.envelope.sha256
    && localReceipt.previousCloseoutSha256 === oldLocal.previousCloseoutSha256
    && finishedAtMs < utc(prior.limits.latestAdmissibleStartAtUtc) ? basis : null;
}

export function readClosedV82LocalOnlyBasis(closeout, read) {
  try {
    if (!equal(closeout, V82_PREVIOUS.controller)) return null;
    const row = readExact(read, closeout);
    if (row.schemaVersion !== "navia-hpreview-local-only-refusal/v1"
        || row.status !== "closed_local_qualified_dual_not_admitted" || row.runId !== v82DualRun
        || row.authorizationId !== v82DualRun.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !equal(row.draftPlan, V82_PREVIOUS.plan) || !equal(row.localQualification.receipt, V82_PREVIOUS.localQualification)
        || !["localDebit", "dualTotalSlotAbsent", "dualEffectSlotAbsent", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["dualDebit", "runnerDispatched", "order5Started", "order6Started", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.providerCallsRecorded !== 0 || row.cookieContentReads !== 0 || row.localBrowserStarts !== 1) return null;
    const { previewOperation: prior } = readExact(read, row.draftPlan);
    const { plan, review, receipt } = row.localQualification;
    const oldLocal = readExact(read, plan), localReceipt = readExact(read, receipt);
    readExact(read, review);
    const finishedAtMs = utc(row.finishedAtUtc);
    if (!isV81Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.browserQualification, row.localQualification) || !equal(prior.postV79Admission, row.intent)
        || !equal(prior.authoritySpend.envelope, row.envelope) || !equal(prior.authoritySpend.approval, row.decision)
        || !equal(oldLocal.authority, { envelope: row.envelope, approval: row.decision })
        || oldLocal.runId !== v82LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || localReceipt.runId !== v82LocalRun || localReceipt.planSha256 !== plan.sha256
        || localReceipt.envelopeSha256 !== row.envelope.sha256 || localReceipt.exitCode !== 0 || localReceipt.launchAttempts !== 1
        || !["namespaceExited", "exitObserved", "browserClosed", "scratchRemoved", "ownedRootRemoved", "hostBuildUnchanged",
          "muted", "localPageVerified", "exactWorkerVerified"].every(k => localReceipt[k] === true)
        || !(utc(localReceipt.startedAtUtc) < utc(localReceipt.finishedAtUtc) && utc(localReceipt.finishedAtUtc) < finishedAtMs)) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs: finishedAtMs, postV82: true };
  } catch { return null; }
}

export function readClosedV83PreviewBasis(closeout, read) {
  try {
    const previous = V83_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_browser_observation_no_go"
        || row.runId !== v83Run || row.authorizationId !== v83Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !["plan", "review", "controller", "terminal", "stop", "terminalManifest", "stopManifest"].every(k => equal(row[k], previous[k]))
        || !equal(row.localQualification.receipt, previous.localQualification)
        || !["localDebit", "dualDebit", "order5Started", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.providerCallsRecorded !== 3) return null;
    const { previewOperation: prior } = readExact(read, previous.plan);
    const terminal = readExact(read, previous.terminal), controller = readExact(read, previous.controller);
    const stop = readExact(read, previous.stop), localReceipt = readExact(read, previous.localQualification);
    readExact(read, previous.review);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    const finishedAtMs = utc(controller.finishedAtUtc);
    const manifest = (ref, payload, name) => {
      const bytes = read(ref);
      return Buffer.isBuffer(bytes) && hash(bytes) === ref.sha256 && bytes.toString() === `${payload.sha256}  ${name}\n`;
    };
    if (!manifest(previous.terminalManifest, previous.terminal, "preview-terminal.json")
        || !manifest(previous.stopManifest, previous.stop, "runner-stop-observation.json")
        || !isV82Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.browserQualification, row.localQualification)
        || oldLocal.previousCloseoutSha256 !== V82_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.ownedRootRemoved !== true || localReceipt.browserClosed !== true
        || ![terminal, controller, stop].every(v => v.runId === v83Run && v.planSha256 === previous.plan.sha256)
        || terminal.failureCode !== "HPREVIEW_OPERATION_BROWSER_OBSERVATION_UNAVAILABLE" || terminal.preflightPassed !== true
        || terminal.operationSucceeded !== false || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.actionLedger.providerCall !== 3
        || terminal.sources[1]?.attemptCount !== null || terminal.sources[1]?.requestCount !== null
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || stop.reason !== "browser_observation_unavailable" || stop.terminalSha256 !== previous.terminal.sha256
        || stop.runnerOwnershipVerified !== true || stop.sigtermSent !== true || stop.sigkillSent !== false || stop.terminalObserved !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= finishedAtMs && finishedAtMs < utc(prior.limits.latestAdmissibleStartAtUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs: finishedAtMs };
  } catch { return null; }
}

export function readClosedV84PreviewBasis(closeout, read) {
  try {
    const previous = V84_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    const review = readExact(read, previous.review);
    const terminal = readExact(read, previous.terminal), controller = readExact(read, previous.controller);
    const localReceipt = readExact(read, previous.localQualification);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    readExact(read, prior.browserQualification.review);
    const finishedAtMs = utc(controller.finishedAtUtc);
    const manifest = read(previous.terminalManifest);
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_preview_seek_no_go"
        || row.runId !== v84Run || row.authorizationId !== v84Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !["plan", "review", "controller", "terminal", "terminalManifest"].every(k => equal(row[k], previous[k]))
        || !["localDebit", "dualDebit", "order5Started", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.primaryFailure !== "B6_PREVIEW_SEEK_BLOCKED" || row.underlyingSeekFailure !== "unknown"
        || row.providerCallsRecorded !== 2
        || !Buffer.isBuffer(manifest) || hash(manifest) !== previous.terminalManifest.sha256
        || manifest.toString() !== `${previous.terminal.sha256}  preview-terminal.json\n`
        || !isV83Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !review || !equal(prior.browserQualification, row.localQualification)
        || !equal(prior.browserQualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V83_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.ownedRootRemoved !== true || localReceipt.browserClosed !== true
        || ![terminal, controller].every(v => v.runId === v84Run && v.planSha256 === previous.plan.sha256)
        || terminal.failureCode !== "B6_CANDIDATE_SEQUENCER_FAILED" || terminal.preflightPassed !== true
        || terminal.sources[0]?.failureCode !== row.primaryFailure || terminal.operationSucceeded !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.actionLedger.providerCall !== 2
        || terminal.sources[1]?.attemptCount !== null || terminal.sources[1]?.requestCount !== null
        || controller.reason !== "operator_exit_nonzero" || controller.custodyDisposal !== "no_bridge_disposal"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= finishedAtMs && finishedAtMs <= utc(prior.limits.parentCleanupDeadlineUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs: finishedAtMs };
  } catch { return null; }
}

export function readClosedV85PreviewBasis(closeout, read) {
  try {
    const previous = V85_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout), disposal = readExact(read, previous.supplementalDisposal);
    const { previewOperation: prior } = readExact(read, previous.plan);
    const review = readExact(read, previous.review);
    const terminal = readExact(read, previous.terminal), controller = readExact(read, previous.controller);
    const stop = readExact(read, previous.stop), localReceipt = readExact(read, previous.localQualification);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    readExact(read, prior.browserQualification.review);
    const finishedAtMs = utc(controller.finishedAtUtc), disposedAtMs = utc(disposal.finishedAtUtc);
    const manifest = (pin, payload, name) => {
      const bytes = read(pin);
      return Buffer.isBuffer(bytes) && hash(bytes) === pin.sha256 && bytes.toString() === `${payload.sha256}  ${name}\n`;
    };
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_browser_proc_missing_no_go"
        || row.runId !== v85Run || row.authorizationId !== v85Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !["plan", "review", "controller", "terminal", "stop", "terminalManifest", "stopManifest", "supplementalDisposal"].every(k => equal(row[k], previous[k]))
        || !["localDebit", "dualDebit", "order5Started", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["order6Started", "automaticRootRemoval", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.observedStop !== "browser_proc_entry_missing" || row.underlyingBrowserExit !== "unknown" || row.providerCallsRecorded !== 3
        || disposal.schemaVersion !== "navia-hpreview-disposal-facts/v1" || disposal.runId !== v85Run || disposal.stagePass !== false
        || !["controller", "terminal"].every(k => equal(disposal[k], previous[k]))
        || !["controllerExitObserved", "exactOwnedRootIdentityVerified", "exactStagedBuildIdentityVerified", "ownedMatchingProcessesAbsent",
          "runtimePortVacant", "hostMountAbsent", "hostBuildUnchanged", "rootRemoved", "stagedBuildRemoved", "withinOriginalDisposalCutoff"]
          .every(k => disposal[k] === true)
        || !manifest(previous.terminalManifest, previous.terminal, "preview-terminal.json")
        || !manifest(previous.stopManifest, previous.stop, "runner-stop-observation.json")
        || !isV84Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1 || !review
        || !equal(prior.browserQualification, row.localQualification) || !equal(prior.browserQualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V84_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.ownedRootRemoved !== true || localReceipt.browserClosed !== true
        || ![terminal, controller, stop].every(v => v.runId === v85Run && v.planSha256 === previous.plan.sha256)
        || terminal.failureCode !== "HPREVIEW_OPERATION_CLEANUP_FAILED" || terminal.preflightPassed !== true
        || terminal.sources[0]?.failureCode !== row.primaryFailure || terminal.operationSucceeded !== false
        || terminal.ownedRootRemoved !== false || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.actionLedger.providerCall !== 3
        || terminal.sources[1]?.attemptCount !== null || terminal.sources[1]?.requestCount !== null
        || controller.reason !== "operator_exit_nonzero" || controller.custodyDisposal !== "no_bridge_disposal"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== false
        || stop.reason !== row.observedStop || stop.terminalSha256 !== previous.terminal.sha256
        || stop.runnerOwnershipVerified !== true || stop.sigtermSent !== true || stop.sigkillSent !== false || stop.terminalObserved !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= finishedAtMs && finishedAtMs < disposedAtMs && disposedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs: disposedAtMs, preparedAtMs: finishedAtMs };
  } catch { return null; }
}

export function readClosedV86PreviewBasis(closeout, read) {
  try {
    const previous = V86_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    const review = readExact(read, previous.review);
    const terminal = readExact(read, previous.terminal), controller = readExact(read, previous.controller);
    const stop = readExact(read, previous.stop), localReceipt = readExact(read, previous.localQualification);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    readExact(read, prior.browserQualification.review);
    const finishedAtMs = utc(controller.finishedAtUtc), disposedAtMs = utc(row.stagedBuildCleanup.finishedAtUtc);
    const manifest = (pin, payload, name) => {
      const bytes = read(pin);
      return Buffer.isBuffer(bytes) && hash(bytes) === pin.sha256 && bytes.toString() === `${payload.sha256}  ${name}\n`;
    };
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_browser_identity_no_go"
        || row.runId !== v86Run || row.authorizationId !== v86Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !["plan", "review", "controller", "terminal", "stop", "terminalManifest", "stopManifest"].every(k => equal(row[k], previous[k]))
        || !["localDebit", "dualDebit", "order5Started", "automaticRootRemoval", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.observedStop !== "browser_identity_invalid" || row.underlyingBrowserIdentityRefusal !== "unknown"
        || row.primaryFailure !== "HPREVIEW_OPERATION_BROWSER_IDENTITY_INVALID" || row.providerCallsRecorded !== 0
        || row.stagedBuildCleanup.stagedBuildRemoved !== true || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || !manifest(previous.terminalManifest, previous.terminal, "preview-terminal.json")
        || !manifest(previous.stopManifest, previous.stop, "runner-stop-observation.json")
        || !isV85Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1 || !review
        || !equal(prior.browserQualification, row.localQualification) || !equal(prior.browserQualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V85_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.ownedRootRemoved !== true || localReceipt.browserClosed !== true
        || ![terminal, controller, stop].every(v => v.runId === v86Run && v.planSha256 === previous.plan.sha256)
        || terminal.failureCode !== row.primaryFailure || terminal.preflightPassed !== true || terminal.operationSucceeded !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.resourceFacts.browserIdentityVerified !== false
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.actionLedger.chromeLaunch !== 1
        || !["runtimeStart", "cookieInjection", "mediaTask", "providerCall"].every(k => terminal.actionLedger[k] === 0)
        || terminal.sources[1]?.attemptCount !== null || terminal.sources[1]?.requestCount !== null
        || controller.reason !== "operator_exit_nonzero" || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || stop.reason !== row.observedStop || stop.terminalSha256 !== previous.terminal.sha256
        || stop.runnerOwnershipVerified !== true || stop.sigtermSent !== true || stop.sigkillSent !== false || stop.terminalObserved !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= finishedAtMs && finishedAtMs <= disposedAtMs && disposedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs: disposedAtMs, preparedAtMs: finishedAtMs };
  } catch { return null; }
}

export function readClosedV87LocalObserverBasis(closeout, read) {
  return readClosedLocalObserverBasis(closeout, read, { previous: V87_PREVIOUS, runId: v87Run,
    previousKey: "previousV86", ancestorPins: V86_PREVIOUS, readAncestor: readClosedV86PreviewBasis,
    failureCode: "multiple_main_candidates" });
}

export function readClosedV88LocalObserverBasis(closeout, read) {
  return readClosedLocalObserverBasis(closeout, read, { previous: V88_PREVIOUS, runId: v88Run,
    previousKey: "previousV87", ancestorPins: V87_PREVIOUS, readAncestor: readClosedV87LocalObserverBasis,
    failureCode: "descendant_launch_args_changed" });
}

function readClosedLocalObserverBasis(closeout, read, { previous, runId, previousKey, ancestorPins, readAncestor, failureCode }) {
  try {
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const ancestor = readAncestor(row[previousKey], read);
    const oldLocal = readExact(read, previous.plan), localReceipt = readExact(read, previous.terminal);
    const observation = readExact(read, previous.controller), intent = readExact(read, previous.intent);
    readExact(read, previous.review);
    const manifest = read(previous.observerManifest);
    const finishedAtMs = utc(row.finishedAtUtc);
    if (!ancestor || row.schemaVersion !== "navia-hpreview-local-observer-closeout/v1"
        || row.status !== "closed_consumed_local_observer_no_go" || row.runId !== runId
        || row.authorizationId !== runId.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !Object.entries({ localPlan: "plan", localReview: "review", localReceipt: "terminal",
          localObservation: "controller", localObservationManifest: "observerManifest", intent: "intent" })
          .every(([key, pin]) => equal(row[key], previous[pin]))
        || !["localDebit", "rootAbsent", "ownedProcessesAbsent", "hostMountAbsent", "hostBuildUnchanged",
          "stagedBuildRemoved", "withinOriginalDisposalCutoff"].every(k => row[k] === true)
        || !["dualDebit", "operationReady", "stagePass"].every(k => row[k] === false)
        || !["runtimeStarts", "cookieReads", "providerCalls", "mediaTasks"].every(k => row[k] === 0)
        || row.observationCode !== failureCode || row.stagedDualRunId !== intent.dual.runId
        || oldLocal.runId !== row.runId || oldLocal.authorizationId !== row.authorizationId || !equal(oldLocal.authority, row.authority)
        || !equal(intent.previous, ancestorPins) || !validTarget(intent.local, ancestor,
          readExact(read, oldLocal.authority.envelope)) || !v79TargetMatches(intent.local, oldLocal, oldLocal.rootBasename)
        || oldLocal.previousCloseoutSha256 !== ancestorPins.controller.sha256
        || !Buffer.isBuffer(manifest) || hash(manifest) !== previous.observerManifest.sha256
        || manifest.toString() !== `${previous.controller.sha256}  browser-observer.json\n`
        || observation.schemaVersion !== "navia-hpreview-local-browser-observer/v1"
        || observation.runId !== row.runId || observation.planSha256 !== previous.plan.sha256
        || observation.phase !== "startup" || observation.outcome !== "refused" || observation.failureCode !== row.observationCode
        || observation.exitObserved !== true || observation.rootAbsent !== true
        || localReceipt.schemaVersion !== "navia-hpreview-standing-local-no-go/v1"
        || localReceipt.runId !== row.runId || localReceipt.planSha256 !== previous.plan.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || localReceipt.exitObserved !== true || localReceipt.exitCode !== 1 || localReceipt.launchAttempts !== 1
        || !["browserClosed", "ownedRootRemoved", "scratchRemoved", "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"]
          .every(k => localReceipt[k] === true)
        || !(utc(localReceipt.startedAtUtc) < utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) <= finishedAtMs && finishedAtMs < utc(oldLocal.deleteByUtc))) return null;
    return { prior: ancestor.prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs: finishedAtMs, ancestor, localOnly: row };
  } catch { return null; }
}

function verifyV87LocalOnlyDebit(input) {
  return verifyLocalObserverDebit(input, { previous: V87_PREVIOUS, ancestorPins: V86_PREVIOUS,
    ancestorFlag: { postV86: true } });
}

function verifyV88LocalOnlyDebit(input) {
  return verifyLocalObserverDebit(input, { previous: V88_PREVIOUS, ancestorPins: V87_PREVIOUS,
    ancestorFlag: { postV87: true } });
}

function verifyLocalObserverDebit({ successor, read, priorIntent, store = previewAttemptStorePath(), storeIdentity },
  { previous, ancestorPins, ancestorFlag }) {
  try {
    const { oldLocal, localReceipt, ancestor, localOnly } = successor;
    if (!verifyV79PredecessorDebit({ successor: { ...ancestor, ...ancestorFlag }, read,
      priorIntent: { ...priorIntent, planSha256: ancestorPins.plan.sha256 }, store, storeIdentity })) return false;
    const { plan, review, terminal } = previous;
    const authority = oldLocal.authority, envelopeBytes = read(authority.envelope), approvalBytes = read(authority.approval);
    const startedAt = utc(localReceipt.startedAtUtc);
    const execution = validateStandingLocalExecution({ planBytes: read(plan), reviewBytes: read(review),
      planSha256: plan.sha256, reviewSha256: review.sha256,
      authority: { references: authority, envelopeBytes, approvalBytes,
        expectedSha256: authority.envelope.sha256, approvalSha256: authority.approval.sha256 },
      previousCloseoutVerified: true, previousCloseoutSha256: ancestorPins.controller.sha256, now: startedAt });
    return Boolean(execution && localReceipt.envelopeSha256 === authority.envelope.sha256
      && previewAuthorityClaimMatches({ ...execution.claim, store, storeIdentity, now: startedAt })
      && v80LocalLineageMatches({ store, storeIdentity, ...ancestorFlag, planSha256: plan.sha256, deleteByUtc: oldLocal.deleteByUtc })
      && v82DualClaimsAbsent({ store, storeIdentity, runId: localOnly.stagedDualRunId,
        decisionId: parseStrictJson(envelopeBytes).decisionId, localReceiptSha256: terminal.sha256 }));
  } catch { return false; }
}

export function readClosedV89PreviewBasis(closeout, read) {
  return readClosedFactsDeadlineBasis(closeout, read, V89_PREVIOUS, v89Run, isV88Successor, V88_PREVIOUS);
}

export function readClosedV91PreviewBasis(closeout, read) {
  return readClosedFactsDeadlineBasis(closeout, read, V91_PREVIOUS, v91Run, isV90Successor, V90_PREVIOUS);
}

export function readClosedV92PreviewBasis(closeout, read) {
  try {
    const previous = V92_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    if (!readExact(read, previous.review)) return null;
    const controller = readExact(read, previous.controller);
    const localReceipt = readExact(read, previous.localQualification);
    const observation = readExact(read, previous.browserObserver);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    readExact(read, prior.browserQualification.review);
    const observedManifest = Buffer.from(`${previous.browserObserver.sha256}  browser-observer.json\n`);
    const disposedAtMs = utc(row.disposedAtUtc), exitedAtMs = utc(controller.finishedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-controller-before-claim-closeout/v1"
        || row.status !== "closed_local_consumed_dual_no_debit" || row.runId !== v92Run
        || row.authorizationId !== v92Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !equal(row.plan, previous.plan) || !equal(row.review, previous.review)
        || !equal(row.controllerReceipt, previous.controller) || !equal(row.localQualification, prior.browserQualification)
        || !["localDebit", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(key => row[key] === true)
        || !["dualDebit", "preflightStarted", "order5Started", "order6Started", "desktopReportPublished",
          "retryUnchangedAllowed", "stagePass"].every(key => row[key] === false)
        || !isV91Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || !equal(prior.browserQualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V91_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || previous.browserObserver.path !== previous.localQualification.path.replace(/qualification\.json$/, "browser-observer.json")
        || !observedManifest.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
          sha256: hash(observedManifest) }))
        || !equal(observation, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: prior.browserQualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || !equal(controller, { schemaVersion: "navia-hpreview-supervisor-exit/v2", runId: row.runId, lastPhase: null,
          reason: "operator_exit_nonzero", operatorExitObserved: true, exitCode: 1, custodyDisposal: "no_bridge_disposal",
          productTerminal: false, stagePass: false, planSha256: previous.plan.sha256, rootAbsent: true,
          finishedAtUtc: row.finishedAtUtc })
        || !(utc(localReceipt.finishedAtUtc) <= exitedAtMs && exitedAtMs <= disposedAtMs && disposedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs: disposedAtMs, preparedAtMs: exitedAtMs };
  } catch { return null; }
}

export function readClosedV93PreviewBasis(closeout, read) {
  try {
    const previous = V93_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    if (!readExact(read, previous.review)) return null;
    const controller = readExact(read, previous.controller), terminal = readExact(read, previous.terminal);
    const graph = readExact(read, previous.graphRefusal), stop = readExact(read, previous.stop);
    const qualification = prior.browserQualification;
    const localReceipt = readExact(read, previous.localQualification);
    const observation = readExact(read, previous.browserObserver);
    const oldLocal = readExact(read, qualification.plan);
    readExact(read, qualification.review);
    const manifest = (pin, name) => Buffer.from(`${pin.sha256}  ${name}\n`);
    const observationText = manifest(previous.browserObserver, "browser-observer.json");
    const finishedAtMs = utc(row.stagedBuildCleanup.finishedAtUtc), exitedAtMs = utc(controller.finishedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_graph_wire_no_go"
        || row.runId !== v93Run || row.authorizationId !== v93Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !Object.entries({ plan:"plan", review:"review", controllerReceipt:"controller", terminal:"terminal",
          terminalManifest:"terminalManifest", graphRefusal:"graphRefusal", graphManifest:"graphManifest",
          stop:"stop", stopManifest:"stopManifest", browserObserver:"browserObserver" })
          .every(([key,pin]) => equal(row[key], previous[pin]))
        || !["localDebit", "dualDebit", "order5Started", "preflightPassed", "primarySourceQualified", "primaryArtifactBound",
          "primaryDisplayCaptured", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.graphFailureCode !== "CONCEPT_GRAPH_INVALID" || row.graphValidationStage !== "wire_validation"
        || row.graphFailureClass !== "candidate_schema" || row.graphSchemaSubcause !== "unknown"
        || row.runnerStopReason !== "browser_proc_entry_missing" || row.stopVsGraphChronology !== "unknown"
        || row.providerCallsRecorded !== 3 || row.stagedBuildCleanup.stagedBuildRemoved !== true
        || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || !manifest(previous.terminal,"preview-terminal.json").equals(read(previous.terminalManifest))
        || !manifest(previous.graphRefusal,"graph-refusal.json").equals(read(previous.graphManifest))
        || !manifest(previous.stop,"runner-stop-observation.json").equals(read(previous.stopManifest))
        || !isV92Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(qualification, row.localQualification) || !equal(qualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V92_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== qualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || previous.browserObserver.path !== previous.localQualification.path.replace(/qualification\.json$/, "browser-observer.json")
        || !observationText.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
           sha256: hash(observationText) }))
        || !equal(observation, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: qualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![controller, terminal, graph, stop].every(v => v.runId === row.runId && v.planSha256 === previous.plan.sha256)
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.previewReadyObserved !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.sources[0].order !== 5 || terminal.sources[1].order !== 6 || terminal.sources[1].requestCount !== null
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.actionLedger.providerCall !== 3
        || terminal.requestTotalsKnown !== false
        || !["primarySourceQualified","primaryArtifactBound","primaryDisplayCaptured"].every(k => terminal.previewPredicate[k] === true)
        || terminal.previewPredicate.graphCompletions !== 0 || terminal.previewPredicate.secondaryCoreEverReady !== false
        || !equal(terminal.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" })
        || graph.schemaVersion !== "navia-hpreview-graph-refusal/v1" || !digest(graph.diagnostic.bindingSha256)
        || graph.diagnostic.validationStage !== row.graphValidationStage || graph.diagnostic.failureClass !== row.graphFailureClass
        || !equal(graph.cleanup, { scratchRemoved: true, rootRemoved: true })
        || stop.schemaVersion !== "navia-hpreview-runner-stop-observation/v1"
        || stop.terminalSha256 !== previous.terminal.sha256 || stop.reason !== row.runnerStopReason
        || stop.runnerOwnershipVerified !== true || stop.sigtermSent !== true || stop.sigkillSent !== false || stop.terminalObserved !== true
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= exitedAtMs && exitedAtMs <= finishedAtMs && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs: exitedAtMs };
  } catch { return null; }
}

export function readClosedV94PreviewBasis(closeout, read) {
  try {
    const previous = V94_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    readExact(read, previous.review);
    const controller = readExact(read, previous.controller), terminal = readExact(read, previous.terminal);
    const graph = readExact(read, previous.graphRefusal), qualification = prior.browserQualification;
    const localReceipt = readExact(read, previous.localQualification);
    const observer = readExact(read, previous.browserObserver);
    const oldLocal = readExact(read, qualification.plan);
    readExact(read, qualification.review);
    const manifest = (pin, name) => Buffer.from(`${pin.sha256}  ${name}\n`);
    const observerText = manifest(previous.browserObserver, "browser-observer.json");
    const finishedAtMs = utc(row.stagedBuildCleanup.finishedAtUtc), preparedAtMs = utc(controller.finishedAtUtc);
    if (row.status !== "closed_consumed_graph_wire_structure_no_go" || row.runId !== v94Run
        || !equal(row.localQualification, qualification) || !equal(qualification.receipt, previous.localQualification)
        || !["localDebit", "dualDebit", "preflightPassed", "rootAbsent", "hostMountAbsent", "stagedBuildRemoved",
          "hostBuildUnchanged", "runnerStopObservationAbsent"].every(key => row[key] === true)
        || !["order6Started", "stagePass", "desktopReportPublished", "runnerSigtermSent", "runnerSigkillSent"].every(key => row[key] === false)
        || !isV93Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || oldLocal.previousCloseoutSha256 !== V93_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== qualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || !manifest(previous.terminal, "preview-terminal.json").equals(read(previous.terminalManifest))
        || !manifest(previous.graphRefusal, "graph-refusal.json").equals(read(previous.graphManifest))
        || !observerText.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
          sha256: hash(observerText) }))
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: qualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![controller, terminal, graph].every(v => v.runId === row.runId && v.planSha256 === previous.plan.sha256)
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false
        || terminal.ownedRootRemoved !== true || terminal.resourceFacts.sigtermSent !== false || terminal.resourceFacts.sigkillSent !== false
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.previewPredicate.secondaryCoreEverReady !== false
        || !equal(terminal.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" })
        || graph.schemaVersion !== "navia-hpreview-graph-refusal/v2" || graph.diagnostic.validationStage !== "wire_validation"
        || graph.diagnostic.failureClass !== "candidate_schema" || !equal(graph.diagnostic.wireViolations, row.wireViolations)
        || !equal(graph.cleanup, { scratchRemoved: true, rootRemoved: true })
        || controller.lastPhase !== "runner_child_owned" || controller.operatorExitObserved !== true
        || controller.exitCode !== 1 || controller.rootAbsent !== true || controller.finishedAtUtc !== row.finishedAtUtc
        || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc) && utc(terminal.finishedAtUtc) <= preparedAtMs
          && preparedAtMs <= finishedAtMs && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV95PreviewBasis(closeout, read) {
  try {
    const previous = V95_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    readExact(read, previous.review);
    const controller = readExact(read, previous.controller);
    const terminal = readExact(read, previous.terminal);
    const localReceipt = readExact(read, previous.localQualification);
    const observer = readExact(read, previous.browserObserver);
    const qualification = prior.browserQualification;
    const oldLocal = readExact(read, qualification.plan);
    readExact(read, qualification.review);
    const manifest = (pin, file) => Buffer.from(`${pin.sha256}  ${file}\n`);
    const observerManifest = manifest(previous.browserObserver, "browser-observer.json");
    const refusal = { upstreamHttpStatus: 429, errorFamily: "http_error" };
    const preparedAtMs = utc(controller.finishedAtUtc);
    const finishedAtMs = utc(row.stagedBuildAbsentVerifiedAtUtc);
    if (row.status !== "closed_consumed_upstream_429_before_graph"
        || ![["plan", "plan"], ["review", "review"], ["controllerReceipt", "controller"], ["terminal", "terminal"],
          ["terminalManifest", "terminalManifest"], ["browserObserver", "browserObserver"]].every(([key, pin]) => equal(row[key], previous[pin]))
        || !["localDebit", "dualDebit", "order5Started", "preflightPassed", "primarySourceQualified", "rootAbsent",
          "localQualificationRootAbsent", "hostMountAbsent", "stagedBuildRemoved", "hostBuildUnchanged"].every(key => row[key] === true)
        || !["order6Started", "stagePass", "graphAdmitted", "desktopReportPublished", "runnerSigtermSent",
          "runnerSigkillSent", "retryUnchangedAllowed"].every(key => row[key] === false)
        || !isV94Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || !equal(qualification, row.localQualification) || !equal(qualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V94_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== qualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || !manifest(previous.terminal, "preview-terminal.json").equals(read(previous.terminalManifest))
        || !observerManifest.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
          sha256: hash(observerManifest) }))
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: qualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![controller, terminal].every(v => v.runId === row.runId && v.planSha256 === previous.plan.sha256)
        || terminal.reviewSha256 !== previous.review.sha256 || terminal.authorizationId !== row.authorizationId
        || terminal.operationSucceeded !== false || terminal.stagePass !== false || terminal.preflightPassed !== true
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.resourceFacts.sigtermSent !== false || terminal.resourceFacts.sigkillSent !== false
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== 1 || row.providerCallsRecorded !== 1
        || terminal.sources[0].order !== 5 || terminal.sources[0].failureCode !== "V3510B_PROVIDER_UNAVAILABLE"
        || terminal.sources[0].attemptCount !== 1 || terminal.sources[1].order !== 6
        || terminal.sources[1].attemptCount !== null || terminal.previewPredicate.secondaryCoreEverReady !== false
        || !equal(terminal.graphOutcome, { terminal: null, failureCode: null, cleanupState: "unknown" })
        || !equal(terminal.primarySynthesisRefusal, refusal) || !equal(row.primarySynthesisRefusal, refusal)
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc
        || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc) && utc(terminal.finishedAtUtc) <= preparedAtMs
          && preparedAtMs <= finishedAtMs && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV96PreviewBasis(closeout, read) {
  try {
    const previous = V96_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    readExact(read, previous.review);
    const controller = readExact(read, previous.controller), terminal = readExact(read, previous.terminal);
    const graph = readExact(read, previous.graphRefusal), qualification = prior.browserQualification;
    const localReceipt = readExact(read, previous.localQualification), observer = readExact(read, previous.browserObserver);
    const oldLocal = readExact(read, qualification.plan);
    readExact(read, qualification.review);
    const manifest = (pin, file) => Buffer.from(`${pin.sha256}  ${file}\n`);
    const observerManifest = manifest(previous.browserObserver, "browser-observer.json");
    const finishedAtMs = utc(row.stagedBuildCleanup.finishedAtUtc), preparedAtMs = utc(controller.finishedAtUtc);
    if (row.status !== "closed_consumed_refrozen_prompt_graph_wire_no_go" || row.runId !== v96Run
        || !["plan", "review", "terminal", "terminalManifest", "graphRefusal", "graphManifest", "browserObserver"]
          .every(key => equal(row[key], previous[key])) || !equal(row.controllerReceipt, previous.controller)
        || !equal(qualification, row.localQualification) || !equal(qualification.receipt, previous.localQualification)
        || !["localDebit", "dualDebit", "order5Started", "preflightPassed", "primarySourceQualified", "primaryArtifactBound",
          "primaryDisplayCaptured", "trueProviderSynthesisCompleted", "promptRefreezeBound", "rootAbsent", "localQualificationRootAbsent",
          "hostMountAbsent", "stagedBuildRemoved", "hostBuildUnchanged", "runnerStopObservationAbsent"].every(key => row[key] === true)
        || !["order6Started", "stagePass", "desktopReportPublished", "runnerSigtermSent", "runnerSigkillSent",
          "retryUnchangedAllowed", "requestTotalsKnown"].every(key => row[key] === false)
        || !isV95Successor(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || oldLocal.previousCloseoutSha256 !== V95_PREVIOUS.controller.sha256 || oldLocal.runId !== v96LocalRun
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== qualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || !manifest(previous.terminal, "preview-terminal.json").equals(read(previous.terminalManifest))
        || !manifest(previous.graphRefusal, "graph-refusal.json").equals(read(previous.graphManifest))
        || !observerManifest.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
          sha256: hash(observerManifest) }))
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: qualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![controller, terminal, graph].every(v => v.runId === row.runId && v.planSha256 === previous.plan.sha256)
        || terminal.reviewSha256 !== previous.review.sha256 || terminal.authorizationId !== row.authorizationId
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.resourceFacts.sigtermSent !== false || terminal.resourceFacts.sigkillSent !== false
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== row.providerCallsRecorded || row.providerCallsRecorded !== 3
        || terminal.sources[1].order !== 6 || terminal.sources[1].attemptCount !== null
        || terminal.previewPredicate.secondaryCoreEverReady !== false
        || !equal(terminal.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" })
        || row.graphFailureCode !== terminal.graphOutcome.failureCode || graph.schemaVersion !== "navia-hpreview-graph-refusal/v2"
        || graph.diagnostic.validationStage !== "wire_validation" || graph.diagnostic.validationStage !== row.validationStage
        || graph.diagnostic.failureClass !== "candidate_schema" || graph.diagnostic.failureClass !== row.failureClass
        || !equal(graph.diagnostic.wireViolations, row.wireViolations)
        || !equal(graph.cleanup, { scratchRemoved: true, rootRemoved: true })
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc) && utc(terminal.finishedAtUtc) <= preparedAtMs
          && preparedAtMs <= finishedAtMs && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV97PreviewBasis(closeout, read) {
  try {
    const previous = V97_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    readExact(read, previous.review);
    const controller = readExact(read, previous.controller), terminal = readExact(read, previous.terminal);
    const graph = readExact(read, previous.graphRefusal), qualification = prior.browserQualification;
    if (!equal(qualification, row.localQualification) || !equal(row.localQualification.receipt, previous.localQualification)) return null;
    const oldLocal = readExact(read, qualification.plan);
    readExact(read, qualification.review);
    const localReceipt = readExact(read, row.localQualification.receipt);
    const observer = readExact(read, previous.browserObserver);
    const manifest = (pin, file) => Buffer.from(`${pin.sha256}  ${file}\n`);
    const observerManifest = manifest(previous.browserObserver, "browser-observer.json");
    const finishedAtMs = utc(row.stagedBuildCleanup.finishedAtUtc), preparedAtMs = utc(controller.finishedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1"
        || row.status !== "closed_consumed_node_rows_wire_no_go" || row.runId !== v97Run
        || !["plan", "review", "terminal", "terminalManifest", "graphRefusal", "graphManifest", "browserObserver"]
          .every(key => equal(row[key], previous[key])) || !equal(row.controllerReceipt, previous.controller)
        || !["localDebit", "dualDebit", "order5Started", "preflightPassed", "primarySourceQualified", "primaryArtifactBound",
          "primaryDisplayCaptured", "rootAbsent", "localQualificationRootAbsent", "hostMountAbsent", "stagedBuildRemoved",
          "hostBuildUnchanged", "runnerStopObservationAbsent", "runtimePortIdle"].every(key => row[key] === true)
        || !["order6Started", "stagePass", "desktopReportPublished", "runnerSigtermSent", "runnerSigkillSent",
          "retryUnchangedAllowed", "requestTotalsKnown"].every(key => row[key] === false)
        || !isV96Successor(prior) || !equal(prior.standingAttempt.previous, V96_PREVIOUS)
        || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1 || oldLocal.runId !== v97LocalRun
        || !["envelope", "approval"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V96_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== qualification.plan.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256 || localReceipt.exitCode !== 0
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved", "hostBuildUnchanged",
          "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifest(previous.terminal, "preview-terminal.json").equals(read(previous.terminalManifest))
        || !manifest(previous.graphRefusal, "graph-refusal.json").equals(read(previous.graphManifest))
        || !observerManifest.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
          sha256: hash(observerManifest) }))
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: qualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![controller, terminal, graph].every(v => v.runId === row.runId && v.planSha256 === previous.plan.sha256)
        || terminal.reviewSha256 !== previous.review.sha256 || terminal.authorizationId !== row.authorizationId
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.resourceFacts.sigtermSent !== false || terminal.resourceFacts.sigkillSent !== false
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== row.providerCallsRecorded || row.providerCallsRecorded !== 3
        || terminal.sources[1].order !== 6 || terminal.sources[1].attemptCount !== null
        || terminal.previewPredicate.secondaryCoreEverReady !== false
        || !equal(terminal.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" })
        || row.graphFailureCode !== terminal.graphOutcome.failureCode || graph.schemaVersion !== "navia-hpreview-graph-refusal/v1"
        || graph.diagnostic.validationStage !== "wire_validation" || graph.diagnostic.validationStage !== row.validationStage
        || graph.diagnostic.failureClass !== "candidate_schema" || graph.diagnostic.failureClass !== row.failureClass
        || row.wireViolationDetail !== "not_proved_by_v1_public_receipt"
        || !equal(graph.cleanup, { scratchRemoved: true, rootRemoved: true })
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || row.stagedBuildCleanup.stagedBuildRemoved !== true
        || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < utc(oldLocal.deleteByUtc)
          && utc(oldLocal.deleteByUtc) < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs <= finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV98PreviewBasis(closeout, read) {
  try {
    const previous = V98_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    readExact(read, previous.review);
    const controller = readExact(read, previous.controller);
    const terminal = readExact(read, previous.terminal);
    const qualification = prior.browserQualification;
    if (!equal(qualification, row.localQualification) || !equal(qualification.receipt, previous.localQualification)) return null;
    const oldLocal = readExact(read, qualification.plan);
    readExact(read, qualification.review);
    const localReceipt = readExact(read, qualification.receipt);
    const observer = readExact(read, previous.browserObserver);
    const finishedAtMs = utc(row.stagingRemovedAtUtc), preparedAtMs = utc(controller.finishedAtUtc);
    const observerManifest = Buffer.from(`${previous.browserObserver.sha256}  browser-observer.json\n`);
    if (row.schemaVersion !== "navia-hpreview-v98-execution-closeout/v1" || row.runId !== v98Run
        || row.status !== "closed_consumed_layout_reopen_no_go"
        || !["plan", "review", "terminalManifest", "controller"].every(key => equal(row[key], previous[key]))
        || !equal(row.publicTerminal, previous.terminal)
        || !["runtimeGraphPublished", "layoutDragged", "ownedRootRemoved", "ownedBrowserScratchRemoved",
          "stagingRemoved", "strictCredentialRemoved", "hostMountAbsent", "hostBuildUnchanged",
          "operationSlotSpent"].every(key => row[key] === true)
        || !["layoutReopened", "layoutReopenFailureCauseKnown", "completeRequestAccountingKnown",
          "order6Started", "desktopDelivery", "retryAllowed", "stagePass"].every(key => row[key] === false)
        || !isV97Successor(prior) || !equal(prior.standingAttempt.previous, V97_PREVIOUS)
        || prior.runId !== row.runId || prior.authorizationId !== terminal.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1 || oldLocal.runId !== v98LocalRun
        || !["envelope", "approval"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V97_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount)
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== qualification.plan.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256 || localReceipt.exitCode !== 0
        || localReceipt.extensionManifestSha256 !== prior.sourceBuildBinding.extensionManifestSha256
        || localReceipt.backgroundJsSha256 !== prior.sourceBuildBinding.backgroundJsSha256
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !Buffer.from(`${previous.terminal.sha256}  preview-terminal.json\n`).equals(read(previous.terminalManifest))
        || !observerManifest.equals(read({ path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
          sha256: hash(observerManifest) }))
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: qualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![controller, terminal].every(value => value.runId === row.runId && value.planSha256 === previous.plan.sha256)
        || terminal.reviewSha256 !== previous.review.sha256 || terminal.preflightPassed !== true
        || terminal.operationSucceeded !== false || terminal.stagePass !== false || terminal.requestTotalsKnown !== false
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== row.actionLedgerProviderCalls || terminal.graphOutboundRequests !== null
        || terminal.sources[1].order !== 6 || terminal.sources[1].attemptCount !== null
        || terminal.previewPredicate.secondaryCoreEverReady !== false
        || terminal.previewPredicate.layoutDragged !== true || terminal.previewPredicate.layoutReopened !== false
        || !equal(terminal.graphOutcome, { terminal: "published", failureCode: null, cleanupState: "complete" })
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < utc(oldLocal.deleteByUtc)
          && utc(oldLocal.deleteByUtc) < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs <= finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

function readClosedFactsDeadlineBasis(closeout, read, previous, runId, isPriorVersion, oldPrevious) {
  try {
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    const review = readExact(read, previous.review);
    const preflight = readExact(read, previous.preflight), controller = readExact(read, previous.controller);
    const localReceipt = readExact(read, previous.localQualification), observation = readExact(read, previous.browserObserver);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    readExact(read, prior.browserQualification.review);
    const exitedAtMs = utc(controller.finishedAtUtc), disposedAtMs = utc(row.stagedBuildCleanup.finishedAtUtc);
    const bytes = read(previous.preflightManifest);
    const manifest = Buffer.from(`${previous.browserObserver.sha256}  browser-observer.json\n`);
    const failures = ["preflight.factsReceiverTimeout", "preflight.factsSenderDeadline"];
    const diagnostic = preflight.diagnostic;
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_preflight_no_go"
        || row.runId !== runId || row.authorizationId !== runId.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !Object.entries({plan:"plan", review:"review", preflightFailure:"preflight", preflightManifest:"preflightManifest",
          controllerReceipt:"controller", browserObserver:"browserObserver"}).every(([key,pin]) => equal(row[key], previous[pin]))
        || !["localDebit", "dualDebit", "scopeHandshakeAccepted", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(k => row[k] === true)
        || !["order5Started", "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(k => row[k] === false)
        || row.primaryFailure !== "B6_CANDIDATE_PREFLIGHT_FAILED" || row.underlyingFactsLatencyCause !== "unknown"
        || row.providerCallsRecorded !== 0 || !equal(row.failedChecks, failures)
        || row.stagedBuildCleanup.stagedBuildRemoved !== true || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || !Buffer.isBuffer(bytes) || hash(bytes) !== previous.preflightManifest.sha256
        || bytes.toString() !== `${previous.preflight.sha256}  preflight-failure.json\n`
        || !isPriorVersion(prior) || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1 || !review
        || !equal(prior.browserQualification, row.localQualification) || !equal(prior.browserQualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== oldPrevious.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || previous.browserObserver.path !== previous.localQualification.path.replace(/qualification\.json$/, "browser-observer.json")
        || !manifest.equals(read({path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"), sha256: hash(manifest)}))
        || !equal(observation, {schemaVersion:"navia-hpreview-local-browser-observer/v1", runId:oldLocal.runId,
          planSha256: prior.browserQualification.plan.sha256, phase:"complete", outcome:"verified", failureCode:null,
          rootAbsent:true, exitObserved:true})
        || ![preflight, controller].every(v => v.runId === runId && v.planSha256 === previous.plan.sha256)
        || !equal(preflight.cleanup, {scratchRemoved:true, rootRemoved:true})
        || diagnostic.phase !== "prerequisites" || diagnostic.receiptStatus !== "failed_checks" || !equal(diagnostic.failedCheckIds, failures)
        || diagnostic.childExitObserved !== true || diagnostic.exitCode !== 1 || diagnostic.exitSignal !== null
        || !equal(diagnostic.scopeHandshake, {parent:"sent", child:"accepted", scopeCheck:"passed"})
        || controller.lastPhase !== "preflight_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= exitedAtMs
          && exitedAtMs <= disposedAtMs && disposedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs: disposedAtMs, preparedAtMs: exitedAtMs };
  } catch { return null; }
}

export function readClosedV90PreviewBasis(closeout, read) {
  try {
    const previous = V90_PREVIOUS;
    if (!equal(closeout, previous.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, previous.plan);
    const review = readExact(read, previous.review);
    const terminal = readExact(read, previous.terminal), stop = readExact(read, previous.stop);
    const cancellation = readExact(read, previous.cancellationObservation), controller = readExact(read, previous.controller);
    const localReceipt = readExact(read, previous.localQualification), observer = readExact(read, previous.browserObserver);
    const oldLocal = readExact(read, prior.browserQualification.plan);
    readExact(read, prior.browserQualification.review);
    const finished = utc(controller.finishedAtUtc), disposed = utc(row.stagedBuildCleanup.finishedAtUtc);
    const manifestOk = (reference, artifact, filename) => {
      const bytes = read(reference);
      return Buffer.isBuffer(bytes) && hash(bytes) === reference.sha256
        && bytes.toString() === `${artifact.sha256}  ${filename}\n`;
    };
    const observerManifest = Buffer.from(`${previous.browserObserver.sha256}  browser-observer.json\n`);
    const observerManifestPin = { path: previous.browserObserver.path.replace(/browser-observer\.json$/, "BROWSER_OBSERVER.sha256"),
      sha256: hash(observerManifest) };
    if (row.schemaVersion !== "navia-hpreview-closed-run/v1" || row.status !== "closed_consumed_source_changed_cancellation_no_go"
        || row.runId !== v90Run || row.authorizationId !== v90Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || !["plan", "review", "terminal", "stop", "controller", "terminalManifest", "stopManifest", "cancellationObservation",
          "cancellationManifest", "browserObserver"].every(key => equal(row[key], previous[key]))
        || !["localDebit", "dualDebit", "order5Started", "scopeHandshakeAndPreflightPassed", "sourceAttributionQualified",
          "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"].every(key => row[key] === true)
        || !["order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"].every(key => row[key] === false)
        || row.primaryFailure !== "B6_STAGE_A_MEDIA_TASK_BLOCKED" || row.mediaTaskTerminal !== "cancelled"
        || row.cancellationInitiator !== "source-changed" || row.cancellationTriggerField !== "unknown"
        || row.observedStop !== "browser_proc_entry_missing" || row.providerCallsRecorded !== 0
        || !manifestOk(previous.terminalManifest, previous.terminal, "preview-terminal.json")
        || !manifestOk(previous.stopManifest, previous.stop, "runner-stop-observation.json")
        || !manifestOk(previous.cancellationManifest, previous.cancellationObservation, "cancellation-observation.json")
        || !equal(cancellation, { schemaVersion: "navia-hpreview-cancellation-observation/v2", runId: v90Run,
          planSha256: previous.plan.sha256, terminalSha256: previous.terminal.sha256,
          observationWindow: "after-outline-binding-through-first-cancelled-poll",
          observedRequests: [{ route: "projection", actor: "worker", http2xxObserved: true }], initiator: "source-changed" })
        || !isV89Successor(prior) || !equal(prior.standingAttempt.previous, V89_PREVIOUS)
        || prior.runId !== row.runId || prior.authorizationId !== row.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || review.reviewedPlanSha256 !== previous.plan.sha256 || !equal(prior.browserQualification, row.localQualification)
        || !equal(prior.browserQualification.receipt, previous.localQualification)
        || oldLocal.previousCloseoutSha256 !== V89_PREVIOUS.controller.sha256
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== prior.browserQualification.plan.sha256
        || localReceipt.exitCode !== 0 || localReceipt.browserClosed !== true || localReceipt.ownedRootRemoved !== true
        || previous.browserObserver.path !== previous.localQualification.path.replace(/qualification\.json$/, "browser-observer.json")
        || !observerManifest.equals(read(observerManifestPin))
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: prior.browserQualification.plan.sha256, phase: "complete", outcome: "verified", failureCode: null,
          rootAbsent: true, exitObserved: true })
        || ![terminal, stop, controller].every(v => v.runId === v90Run && v.planSha256 === previous.plan.sha256)
        || terminal.authorizationId !== row.authorizationId || terminal.reviewSha256 !== previous.review.sha256
        || terminal.failureCode !== "HPREVIEW_OPERATION_BROWSER_PROC_ENTRY_MISSING"
        || !["preflightPassed", "ownedRootRemoved", "ownedBrowserScratchRemoved", "browserIdentityVerified",
          "actionLedgerIntegrityKnown"].every(key => terminal[key] === true)
        || !["operationSucceeded", "previewReadyObserved", "stagePass", "requestTotalsKnown"].every(key => terminal[key] === false)
        || terminal.sources[0]?.failureCode !== row.primaryFailure || terminal.sources[0].disposition !== "blocked"
        || terminal.sources[0].requestCount !== null || terminal.sources[1]?.attemptCount !== null || terminal.sources[1].requestCount !== null
        || terminal.primarySourceAttribution?.qualified !== true || terminal.primarySourceAttribution.observationAvailability !== "valid"
        || !equal(terminal.mediaTaskTerminal, { state: "cancelled", reason: "cancelled" })
        || terminal.actionLedger.sourceAttempt !== 1 || terminal.actionLedger.mediaTask !== 1
        || terminal.actionLedger.providerCall !== 0 || terminal.actionLedger.runtimeSynthesize !== 0
        || stop.reason !== row.observedStop || stop.terminalSha256 !== previous.terminal.sha256
        || !["runnerOwnershipVerified", "terminalObserved", "sigtermSent"].every(key => stop[key] === true && terminal.resourceFacts[key] === true)
        || stop.sigkillSent !== false || terminal.resourceFacts.sigkillSent !== false
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.custodyDisposal !== "no_bridge_disposal" || controller.productTerminal !== false
        || row.stagedBuildCleanup.stagedBuildRemoved !== true || row.stagedBuildCleanup.withinOriginalDisposalCutoff !== true
        || row.finishedAtUtc !== controller.finishedAtUtc || !(utc(localReceipt.finishedAtUtc) <= utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= finished && finished < utc(prior.limits.latestAdmissibleStartAtUtc)
          && finished < disposed && disposed < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs: disposed, preparedAtMs: finished };
  } catch { return null; }
}

function readClosedConsumedPreflightBasis(closeout, read, { previous, runId, authorizationId, priorProfile, failedCheckIds }) {
  try {
    if (closeout?.status !== "closed_consumed_preflight_no_go" || closeout.runId !== runId
        || closeout.authorizationId !== authorizationId
        || !Object.entries({ plan: previous.plan, review: previous.review,
          localQualification: previous.localQualification, preflightFailure: previous.preflight,
          controllerReceipt: previous.controller }).every(([key, pin]) => equal(closeout[key], pin))
        || !["localDebit", "dualDebit", "rootAbsent", "hostMountAbsent", "hostBuildUnchanged", "stagedBuildRemoved"]
          .every(key => closeout[key] === true)
        || !["order5Started", "order6Started", "requestTotalsKnown", "desktopReportPublished", "retryUnchangedAllowed", "stagePass"]
          .every(key => closeout[key] === false) || closeout.providerCallsRecorded !== 0) return null;
    const plan = readExact(read, previous.plan);
    readExact(read, previous.review);
    const localReceipt = readExact(read, previous.localQualification);
    const preflight = readExact(read, previous.preflight);
    const controller = readExact(read, previous.controller);
    const { previewOperation: prior } = plan;
    const oldLocal = readExact(read, prior.browserQualification.plan);
    const finishedAtMs = utc(controller.finishedAtUtc);
    if (prior.runId !== runId || prior.authorizationId !== authorizationId || !priorProfile(prior)
        || prior.authoritySpend?.slot !== 2 || prior.authoritySpend?.effectSlot !== 1
        || !equal(prior.browserQualification.receipt, previous.localQualification)
        || localReceipt.planSha256 !== prior.browserQualification.plan.sha256 || localReceipt.runId !== oldLocal.runId
        || localReceipt.exitCode !== 0 || !(utc(localReceipt.finishedAtUtc) < finishedAtMs)
        || ![controller, preflight].every(row => row.runId === runId && row.planSha256 === previous.plan.sha256)
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.productTerminal !== false || controller.stagePass !== false
        || closeout.finishedAtUtc !== controller.finishedAtUtc
        || !equal(preflight.cleanup, { scratchRemoved: true, rootRemoved: true })
        || !equal(preflight.diagnostic, { receiptStatus: "failed_checks", phase: "prerequisites",
          failedCheckIds, childExitObserved: true, exitCode: 1, exitSignal: null,
          scopeHandshake: { parent: "sent", child: "accepted", scopeCheck: "passed" } })) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs: finishedAtMs };
  } catch { return null; }
}

function runTime(runId) {
  const match = /^gc-b6b-(\d{4})(\d\d)(\d\d)T(\d\d)(\d\d)(\d\d)Z$/.exec(runId ?? "");
  return match ? utc(`${match[1]}-${match[2]}-${match[3]}T${match[4]}:${match[5]}:${match[6]}Z`) : NaN;
}

export function v79FreshRootBasename(runId) {
  return `nhp-${hash(`navia-post-v79-owned-root/v1\0${runId}`).slice(0, 16)}`;
}

const targetKeys = ["runId", "authorizationId", "rootBasename", "latestStartUtc", "sessionStopUtc", "cleanupByUtc", "deleteByUtc"];
function validTarget(target, basis, window, wholeSecond = false) {
  if (!exact(target, targetKeys) || typeof target.runId !== "string"
      || target.authorizationId !== target.runId.replace(/^gc-b6b-/, "authorization-hpreview-c3b-")
      || target.rootBasename !== v79FreshRootBasename(target.runId)
      || [basis.prior.rootBinding.basename, basis.oldLocal.rootBasename].includes(target.rootBasename)) return false;
  if (wholeSecond && !targetKeys.slice(3).every(key => /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/.test(target[key]))) {
    return false;
  }
  const start = runTime(target.runId);
  const [latest, session, cleanup, dispose] = targetKeys.slice(3).map(key => utc(target[key]));
  return basis.finishedAtMs < start && start <= latest && utc(window.notBeforeUtc) < latest
    && latest < session && session < cleanup && cleanup < dispose && dispose <= utc(window.expiresAtUtc);
}

export function v79TargetMatches(target, operation, rootBasename) {
  return equal(target, { runId: operation.runId, authorizationId: operation.authorizationId, rootBasename,
    latestStartUtc: operation.latestStartUtc, sessionStopUtc: operation.sessionStopUtc,
    cleanupByUtc: operation.cleanupByUtc, deleteByUtc: operation.deleteByUtc });
}

function v97ScopeMatches(scope, read) {
  if (!exact(scope, ["schemaVersion", "status", "doNotExecute", "predecessorCloseout", "qualification", "sourceReviewPaths"])
      || scope.schemaVersion !== "navia-hpreview-after-v97-offline-scope/v1"
      || scope.status !== "offline_proposal_not_live_authority" || scope.doNotExecute !== true
      || !equal(scope.predecessorCloseout, V97_PREVIOUS.closeout) || !equal(scope.qualification, V97_SYNTHETIC_QUALIFICATION)
      || !Array.isArray(scope.sourceReviewPaths) || scope.sourceReviewPaths.length === 0
      || !scope.sourceReviewPaths.every(path => typeof path === "string" && path.length > 0)
      || new Set(scope.sourceReviewPaths).size !== scope.sourceReviewPaths.length) return false;
  const receipt = readExact(read, scope.qualification);
  return receipt.syntheticOnly === true && receipt.qualified === true && receipt.result === "qualified"
    && receipt.attemptAdmitted === true && receipt.httpDispatches === 1 && receipt.adapterHttpAttempts === 1
    && receipt.upstreamHttpStatus === 200 && receipt.toolAccepted === true && receipt.projectedSchemaAccepted === true
    && receipt.localSchemaAndEvidenceAccepted === true && receipt.transportClosed === true
    && receipt.rawResponsePersisted === false && receipt.productionStateChanged === false;
}

export function readClosedV99PreviewBasis(closeout, read) {
  try {
    const p = V99_PREVIOUS;
    if (!equal(closeout, p.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const graph = readExact(read, p.graphRefusal), proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const manifestMatches = (manifest, entry, name) => Buffer.from(`${entry.sha256}  ${name}\n`).equals(read(manifest));
    const localManifest = (entry, receipt, name) => manifestMatches({
      path: entry.path.replace(/[^/]+$/, name), sha256: hash(`${entry.sha256}  ${receipt}\n`),
    }, entry, receipt);
    const preparedAtMs = utc(controller.finishedAtUtc), finishedAtMs = utc(row.disposal?.removedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v99-execution-closeout/v1" || row.runId !== v99Run
        || row.status !== "closed_consumed_graph_finish_incomplete_no_go"
        || !["plan", "review", "terminalManifest", "controller", "graphRefusal", "graphManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.publicTerminal, p.terminal)
        || !["primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "ownedRootRemoved",
          "ownedBrowserScratchRemoved", "operationSlotSpent"].every(key => row[key] === true)
        || !["graphPublished", "layoutExercised", "order6Started", "desktopDelivery", "requestTotalsKnown",
          "retryAllowed", "stagePass"].every(key => row[key] === false)
        || !["stagingRemoved", "strictCredentialRemoved", "hostBuildUnchanged", "hostMountAbsent",
          "withinOriginalDeletionDeadline"].every(key => row.disposal[key] === true)
        || row.graphFailure !== "finish_incomplete" || row.validationStage !== "response_unpack"
        || !isV98Successor(prior) || !equal(prior.standingAttempt.previous, V98_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, prior.postV79Admission)
        || prior.runId !== v99Run || prior.authorizationId !== terminal.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || !manifestMatches(p.terminalManifest, p.terminal, "preview-terminal.json")
        || !manifestMatches(p.graphManifest, p.graphRefusal, "graph-refusal.json")
        || !localManifest(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !localManifest(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || ![terminal, controller, graph].every(value => value.runId === v99Run && value.planSha256 === p.plan.sha256)
        || graph.schemaVersion !== "navia-hpreview-graph-refusal/v1"
        || !exact(graph.diagnostic, ["bindingSha256", "validationStage", "failureClass"])
        || !digest(graph.diagnostic.bindingSha256) || graph.diagnostic.validationStage !== row.validationStage
        || graph.diagnostic.failureClass !== row.graphFailure || !equal(graph.cleanup, { scratchRemoved: true, rootRemoved: true })
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.requestTotalsKnown !== false || terminal.graphOutboundRequests !== null
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== 5 || row.actionLedgerProviderCalls !== 5
        || !equal(terminal.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" })
        || !["layoutDragged", "layoutReopened", "secondaryCoreEverReady"].every(key => terminal.previewPredicate[key] === false)
        || terminal.sources[1].requestCount !== null || terminal.sources[1].attemptCount !== null
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v99LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V98_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < utc(prior.limits.latestAdmissibleStartAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV100PreviewBasis(closeout, read) {
  try {
    const p = V100_PREVIOUS;
    if (!equal(closeout, p.closeout)) return null;
    const row = readExact(read, closeout), controller = readExact(read, p.controller);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const localManifest = (entry, basename, filename) => {
      const bytes = Buffer.from(`${entry.sha256}  ${basename}\n`);
      return bytes.equals(read(ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    const preparedAtMs = utc(controller.finishedAtUtc), finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v100-execution-closeout/v1" || row.runId !== v100Run
        || row.status !== "closed_consumed_prepared_hook_no_go"
        || !["plan", "review", "controller"].every(key => equal(row[key], p[key]))
        || !equal(row.actual, { candidatePrepared: true, preparedHookPassed: false, preflightStarted: false,
          runnerStarted: false, order5Started: false, order6Started: false, providerCallsRecorded: 0,
          requestTotalsKnown: false, desktopDelivery: false, publicProductTerminal: false })
        || row.failureCode !== "B6_CANDIDATE_PREPARE_FAILED" || row.operationSlotSpent !== true
        || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostMountAbsent", "hostBuildUnchanged",
          "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || row.diagnosis?.testPin !== V100_REVIEW_ONLY_TEST || row.diagnosis.liveHookExceptionCaptured !== false
        || !isV99Successor(prior) || !equal(prior.standingAttempt.previous, V99_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, prior.postV79Admission)
        || prior.runId !== v100Run || prior.authorizationId !== v100Run.replace("gc-b6b-", "authorization-hpreview-c3b-")
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.runId !== v100Run || controller.planSha256 !== p.plan.sha256
        || controller.lastPhase !== "owned_root_created" || controller.reason !== "operator_nonzero_before_recorded_preflight_child"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.productTerminal !== false || controller.stagePass !== false || controller.custodyDisposal !== "no_bridge_disposal"
        || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v100LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V99_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !localManifest(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !localManifest(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < preparedAtMs && preparedAtMs <= utc(prior.limits.latestAdmissibleStartAtUtc)
          && preparedAtMs < finishedAtMs && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV101PreviewBasis(closeout, read) {
  try {
    const p = V101_PREVIOUS;
    if (!equal(closeout, p.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const manifestMatches = (entry, basename, filename, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${basename}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    const preparedAtMs = utc(controller.finishedAtUtc), finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v101-execution-closeout/v1" || row.runId !== v101Run
        || row.status !== "closed_consumed_order5_unexpected_no_go"
        || !["plan", "review", "controller", "terminalManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.previewTerminal, p.terminal)
        || !equal(row.actual, { candidatePrepared: true, preparedHookPassed: true, preflightPassed: true,
          runnerStarted: true, order5Started: true, order5SourceQualified: true, order5ArtifactBound: true,
          order5DisplayCaptured: true, order5FullReady: false, order6Started: false, providerCallsRecorded: 3,
          requestTotalsKnown: false, graphOutboundRequests: null, graphTerminal: null, desktopDelivery: false,
          publicProductTerminalRecordPresent: true, controllerClaimsProductTerminal: false })
        || row.failureCode !== "B6_CANDIDATE_SEQUENCER_FAILED" || row.order5FailureCode !== "B6_RUNNER_UNEXPECTED_FAILURE"
        || row.rootCause !== "unknown" || row.operationSlotSpent !== true || row.localSlotSpent !== true
        || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostMountAbsent", "hostBuildUnchanged",
          "ownedBrowserScratchRemoved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || !isV100Successor(prior) || !equal(prior.standingAttempt.previous, V100_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, prior.postV79Admission)
        || prior.runId !== v101Run || prior.authorizationId !== terminal.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || ![terminal, controller].every(value => value.runId === v101Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, "preview-terminal.json", null, p.terminalManifest)
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.failureCode !== row.failureCode || terminal.sources[0].failureCode !== row.order5FailureCode
        || terminal.requestTotalsKnown !== false || terminal.graphOutboundRequests !== null
        || !equal(terminal.graphOutcome, { terminal: null, failureCode: null, cleanupState: "unknown" })
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== 3
        || !["primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured"].every(key => terminal.previewPredicate[key] === true)
        || !["primaryFullEverReady", "secondaryCoreEverReady"].every(key => terminal.previewPredicate[key] === false)
        || terminal.sources[1].requestCount !== null || terminal.sources[1].attemptCount !== null
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        // A published terminal record does not imply the supervisor claimed a product terminal.
        || controller.productTerminal !== false || controller.stagePass !== false || controller.custodyDisposal !== "no_bridge_disposal"
        || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v101LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V100_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v101Run)
          && runTime(v101Run) < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV102PreviewBasis(closeout, read) {
  try {
    const p = V102_PREVIOUS;
    if (!equal(closeout, p.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const cancellation = readExact(read, p.cancellationObservation);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const manifestMatches = (entry, basename, filename, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${basename}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    const preparedAtMs = utc(controller.finishedAtUtc), finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v102-execution-closeout/v1" || row.runId !== v102Run
        || row.status !== "closed_consumed_order5_source_changed_no_go"
        || !["plan", "review", "controller", "terminalManifest", "cancellationObservation", "cancellationManifest"]
          .every(key => equal(row[key], p[key])) || !equal(row.previewTerminal, p.terminal)
        || row.operationSlotSpent !== true || row.localSlotSpent !== true || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostMountAbsent", "hostBuildUnchanged",
          "ownedBrowserScratchRemoved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || row.actual.order6Started !== false || row.actual.desktopDelivery !== false
        || row.actual.publicProductTerminalRecordPresent !== true || row.actual.controllerClaimsProductTerminal !== false
        || !isV101Successor(prior) || !equal(prior.standingAttempt.previous, V101_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, prior.postV79Admission)
        || prior.runId !== v102Run || prior.authorizationId !== terminal.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || ![terminal, controller, cancellation].every(value => value.runId === v102Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, "preview-terminal.json", null, p.terminalManifest)
        || !manifestMatches(p.cancellationObservation, "cancellation-observation.json", null, p.cancellationManifest)
        || cancellation.schemaVersion !== "navia-hpreview-cancellation-observation/v3"
        || cancellation.terminalSha256 !== p.terminal.sha256
        || cancellation.observationWindow !== "after-outline-binding-through-first-cancelled-poll"
        || cancellation.initiator !== "source-changed" || cancellation.sourceChange !== "different-video"
        || !equal(cancellation.observedRequests, [{ route: "projection", actor: "worker", http2xxObserved: false }])
        || !equal(row.cancellation, { initiator: cancellation.initiator, sourceChange: cancellation.sourceChange,
          observedRequest: cancellation.observedRequests[0], trigger: "unknown" })
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || row.order5FailureCode !== "B6_STAGE_A_MEDIA_TASK_BLOCKED" || terminal.sources[0].failureCode !== row.order5FailureCode
        || !equal(terminal.mediaTaskTerminal, { state: "cancelled", reason: "cancelled" })
        || terminal.requestTotalsKnown !== false || terminal.graphOutboundRequests !== null
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.providerCall !== 0 || terminal.previewPredicate.primarySourceQualified !== true
        || !["primaryArtifactBound", "primaryDisplayCaptured", "primaryFullEverReady", "secondaryCoreEverReady"]
          .every(key => terminal.previewPredicate[key] === false)
        || terminal.sources[1].requestCount !== null || terminal.sources[1].attemptCount !== null
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.productTerminal !== false || controller.stagePass !== false || controller.custodyDisposal !== "no_bridge_disposal"
        || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v102LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V101_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v102Run) && runTime(v102Run) < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV103PreviewBasis(closeout, read) {
  try {
    const p = V103_PREVIOUS;
    if (!equal(closeout, p.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const manifestMatches = (entry, basename, filename, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${basename}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    const preparedAtMs = utc(controller.finishedAtUtc), finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v103-execution-closeout/v1" || row.runId !== v103Run
        || row.status !== "closed_consumed_primary_full_secondary_not_ready"
        || !["plan", "review", "controller", "terminalManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.previewTerminal, p.terminal) || Object.hasOwn(row, "cancellation")
        || row.operationSlotSpent !== true || row.localSlotSpent !== true || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostMountAbsent", "hostBuildUnchanged",
          "ownedBrowserScratchRemoved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || !["preflightPassed", "primaryFullEverReady", "secondaryAttemptObserved", "layoutDragged", "layoutReopened",
          "publicProductTerminalRecordPresent"].every(key => row.actual[key] === true)
        || !["secondaryCoreEverReady", "desktopDelivery", "controllerClaimsProductTerminal", "requestTotalsKnown"]
          .every(key => row.actual[key] === false)
        || row.actual.secondaryFirstFailure !== "unknown"
        || !isV102Successor(prior) || !equal(prior.standingAttempt.previous, V102_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, prior.postV79Admission)
        || prior.runId !== v103Run || prior.authorizationId !== terminal.authorizationId
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || ![terminal, controller].every(value => value.runId === v103Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, "preview-terminal.json", null, p.terminalManifest)
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.failureCode !== "B6_CANDIDATE_SEQUENCER_FAILED" || row.actual.publicFailureCode !== terminal.failureCode
        || terminal.sources[0].order !== 5 || terminal.sources[0].failureCode !== row.actual.primaryMachineRowFailureCode
        || terminal.sources[1].order !== 6 || terminal.sources[1].qualified !== false
        || terminal.sources[1].artifactBound !== false || terminal.sources[1].requestCount !== null
        || terminal.sources[1].attemptCount !== null || terminal.mediaTaskTerminal !== null
        || terminal.requestTotalsKnown !== false || terminal.graphOutboundRequests !== 1
        || !equal(terminal.graphOutcome, { terminal: "published", failureCode: null, cleanupState: "complete" })
        || !equal(row.actual.graphOutcome, terminal.graphOutcome)
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 2
        || terminal.actionLedger.mediaTask !== 2 || terminal.actionLedger.providerCall !== row.actual.ledgerProviderCalls
        || !["primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "primaryFullEverReady",
          "graphCleanupKnown", "layoutDragged", "layoutReopened"].every(key => terminal.previewPredicate[key] === true)
        || !["secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady"]
          .every(key => terminal.previewPredicate[key] === false)
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.rootAbsent !== true
        || controller.productTerminal !== false || controller.stagePass !== false || controller.custodyDisposal !== "no_bridge_disposal"
        || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v103LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V102_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v103Run) && runTime(v103Run) < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV104PreviewBasis(closeout, read) {
  try {
    const p = V104_PREVIOUS;
    if (!equal(closeout, p.closeout)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review), intent = readExact(read, V104_ADMISSION);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const refusal = readExact(read, row.order6Refusal);
    const manifestMatches = (entry, basename, filename, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${basename}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    const preparedAtMs = utc(controller.finishedAtUtc), finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v104-execution-closeout/v1" || row.runId !== v104Run
        || row.status !== "closed_no_complete_human_preview"
        || !["plan", "review", "controller", "terminalManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.previewTerminal, p.terminal)
        || row.operationSlotSpent !== true || row.localSlotSpent !== true || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostBuildUnchanged",
          "ownedBrowserScratchRemoved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || !["preflightPassed", "primaryFullEverReady", "secondaryAttemptObserved"].every(key => row.actual[key] === true)
        || !["secondaryCoreEverReady", "desktopDelivery", "desktopManifestVerified", "requestTotalsKnown"]
          .every(key => row.actual[key] === false)
        || !equal(refusal, { schemaVersion: "navia-hpreview-order6-refusal/v1", runId: v104Run,
          planSha256: p.plan.sha256, terminalSha256: p.terminal.sha256, order: 6,
          refusal: { stage: "source_qualification", category: "source_unavailable", qualificationEvidence: "valid" } })
        || !equal(row.actual.secondaryFirstRefusal, refusal.refusal)
        || !manifestMatches(row.order6Refusal, "order6-refusal.json", null, row.order6RefusalManifest)
        || !isV103Successor(prior) || !equal(prior.standingAttempt.previous, V103_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, V104_ADMISSION) || !equal(prior.postV79Admission, V104_ADMISSION)
        || intent.schemaVersion !== "navia-hpreview-v103-successor-intent/v1"
        || !equal(intent.previous, V103_PREVIOUS) || !equal(intent.buildReview, V104_BUILD_REVIEW)
        || prior.runId !== v104Run || prior.authorizationId !== terminal.authorizationId
        || !v79TargetMatches(intent.dual, { runId: prior.runId, authorizationId: prior.authorizationId,
          latestStartUtc: prior.limits.latestAdmissibleStartAtUtc, sessionStopUtc: prior.limits.sessionStopAtUtc,
          cleanupByUtc: prior.limits.parentCleanupDeadlineUtc, deleteByUtc: prior.deleteByUtc }, prior.rootBinding.basename)
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || ![terminal, controller].every(value => value.runId === v104Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, "preview-terminal.json", null, p.terminalManifest)
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.failureCode !== "B6_CANDIDATE_SEQUENCER_FAILED" || row.actual.publicFailureCode !== terminal.failureCode
        || terminal.sources[0].order !== 5 || terminal.sources[1].order !== 6 || terminal.sources[1].qualified !== false
        || terminal.sources[1].artifactBound !== false || terminal.sources[1].requestCount !== null
        || terminal.sources[1].attemptCount !== null || terminal.mediaTaskTerminal !== null
        || terminal.requestTotalsKnown !== false || terminal.graphOutboundRequests !== 1
        || !equal(terminal.graphOutcome, { terminal: "published", failureCode: null, cleanupState: "complete" })
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 2
        || terminal.actionLedger.mediaTask !== 2 || terminal.actionLedger.providerCall !== row.actual.ledgerProviderCalls
        || !["primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "primaryFullEverReady",
          "graphCleanupKnown", "layoutDragged", "layoutReopened"].every(key => terminal.previewPredicate[key] === true)
        || !["secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady"]
          .every(key => terminal.previewPredicate[key] === false)
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.exitCode !== row.actual.controllerExitCode
        || controller.rootAbsent !== true || controller.productTerminal !== false || controller.stagePass !== false
        || controller.custodyDisposal !== "no_bridge_disposal" || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v104LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !v79TargetMatches(intent.local, oldLocal, oldLocal.rootBasename)
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V103_PREVIOUS.controller.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== oldLocal.previousCloseoutSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v104Run) && runTime(v104Run) < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs };
  } catch { return null; }
}

export function readClosedV106PreviewBasis(closeout, read) {
  try {
    const p = V106_PREVIOUS;
    if (!equal(closeout, V106_CLOSEOUT)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review), intent = readExact(read, V106_ADMISSION);
    const buildReview = readExact(read, V106_BUILD_REVIEW);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const refusal = readExact(read, row.graphRefusal);
    const sourceFreeze = readExact(read, row.sourceFreeze);
    const previousPinProof = readV105SnapshotPinProof(row.proof, read, buildReview);
    const manifestMatches = (entry, basename, filename, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${basename}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    const originalDebitAtMs = utc(row.originalDebitUtc), preparedAtMs = utc(controller.finishedAtUtc);
    const finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v106-execution-closeout/v1" || row.runId !== v106Run
        || row.status !== "closed_no_complete_human_preview"
        || !["plan", "review", "controller", "terminalManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.previewTerminal, p.terminal)
        || row.operationSlotSpent !== true || row.localSlotSpent !== true || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostBuildUnchanged",
          "ownedBrowserScratchRemoved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || row.actual.preflightPassed !== true || row.actual.secondaryFirstRefusal !== null
        || !["primaryFullEverReady", "secondaryAttemptObserved", "secondaryCoreEverReady", "desktopDelivery",
          "desktopManifestVerified", "requestTotalsKnown", "graphPublished"].every(key => row.actual[key] === false)
        || row.order6Refusal !== null || row.order6RefusalManifest !== null
        || !exact(refusal.diagnostic, ["bindingSha256", "validationStage", "failureClass"])
        || !digest(refusal.diagnostic.bindingSha256)
        || refusal.schemaVersion !== "navia-hpreview-graph-refusal/v1" || refusal.runId !== v106Run
        || refusal.planSha256 !== p.plan.sha256 || refusal.diagnostic.validationStage !== "scope_expansion"
        || refusal.diagnostic.failureClass !== "edge_endpoint" || row.actual.graphValidationStage !== refusal.diagnostic.validationStage
        || row.actual.graphFailureClass !== refusal.diagnostic.failureClass
        || !equal(refusal.cleanup, { scratchRemoved: true, rootRemoved: true })
        || !manifestMatches(row.graphRefusal, "graph-refusal.json", null, row.graphRefusalManifest)
        || !isV105Successor(prior) || !equal(prior.standingAttempt.previous, V105_PREVIOUS)
        || !equal(prior.standingAttempt.changeEvidence, V106_ADMISSION) || !equal(prior.postV79Admission, V106_ADMISSION)
        || intent.schemaVersion !== "navia-hpreview-v105-successor-intent/v1" || !equal(intent.previous, V105_PREVIOUS)
        || !equal(intent.localOnlyCloseout, V105_CLOSEOUT) || !equal(intent.buildReview, V106_BUILD_REVIEW)
        || prior.runId !== v106Run || prior.authorizationId !== terminal.authorizationId
        || !v79TargetMatches(intent.dual, { runId: prior.runId, authorizationId: prior.authorizationId,
          latestStartUtc: prior.limits.latestAdmissibleStartAtUtc, sessionStopUtc: prior.limits.sessionStopAtUtc,
          cleanupByUtc: prior.limits.parentCleanupDeadlineUtc, deleteByUtc: prior.deleteByUtc }, prior.rootBinding.basename)
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || prior.sourceBuildBinding.sourceReview !== row.sourceFreeze.path
        || prior.sourceBuildBinding.sourceReviewSha256 !== row.sourceFreeze.sha256
        || !v105ExecutionPinsMatch(previousPinProof, sourceFreeze.sourcePins, prior.sourceBuildBinding.sourcePinCount)
        || ![terminal, controller].every(value => value.runId === v106Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, "preview-terminal.json", null, p.terminalManifest)
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.failureCode !== "B6_CANDIDATE_SEQUENCER_FAILED" || row.actual.publicFailureCode !== terminal.failureCode
        || terminal.sources[0].order !== 5 || terminal.sources[1].order !== 6 || terminal.sources[1].qualified !== false
        || terminal.sources[1].artifactBound !== false || terminal.sources[1].requestCount !== null
        || terminal.sources[1].attemptCount !== null || terminal.requestTotalsKnown !== false
        || terminal.graphOutboundRequests !== null || row.actual.graphOutboundRequests !== null
        || !equal(terminal.graphOutcome, { terminal: "failed", failureCode: "CONCEPT_GRAPH_INVALID", cleanupState: "complete" })
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedgerIntegrityKnown !== true || terminal.actionLedger.sourceAttempt !== 1
        || terminal.actionLedger.mediaTask !== 1 || terminal.actionLedger.providerCall !== row.actual.ledgerProviderCalls
        || !["primarySourceQualified", "primaryArtifactBound", "primaryDisplayCaptured", "graphCleanupKnown"]
          .every(key => terminal.previewPredicate[key] === true)
        || !["primaryFullEverReady", "secondaryCoreEverReady", "pairEverReady", "completeMediaFeedbackEverReady",
          "layoutDragged", "layoutReopened"].every(key => terminal.previewPredicate[key] === false)
        || terminal.previewPredicate.graphCompletions !== 0
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.exitCode !== row.actual.controllerExitCode
        || controller.rootAbsent !== true || controller.productTerminal !== false || controller.stagePass !== false
        || controller.custodyDisposal !== "no_bridge_disposal" || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v106LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !v79TargetMatches(intent.local, oldLocal, oldLocal.rootBasename)
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V105_CLOSEOUT.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== V105_CLOSEOUT.sha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "qualification.json", "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "browser-observer.json", "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(runTime(oldLocal.runId) <= utc(localReceipt.startedAtUtc)
          && utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v106Run) && runTime(v106Run) <= originalDebitAtMs
          && originalDebitAtMs <= utc(intent.dual.latestStartUtc) && originalDebitAtMs < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, finishedAtMs, preparedAtMs, originalDebitAtMs, buildReview,
      previousPinProof, previousExecutionPins: sourceFreeze.sourcePins };
  } catch { return null; }
}

export function readClosedV107PreviewBasis(closeout, read) {
  try {
    const p = V107_PREVIOUS;
    if (!equal(closeout, V107_CLOSEOUT)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review), intent = readExact(read, V107_ADMISSION);
    const buildReview = readExact(read, V107_BUILD_REVIEW);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const { sourcePins: previousExecutionPins } = readExact(read, row.sourceFreeze);
    const previousPinProof = readV106SnapshotPinProof(row.proof, read, buildReview);
    const strictQualification = readV107StrictQualification(row.strictSyntheticQualification, read);
    const manifestMatches = (entry, name, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${entry.path.split("/").at(-1)}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, name), hash(bytes))));
    };
    const originalDebitAtMs = utc(row.originalDebitUtc), preparedAtMs = utc(controller.finishedAtUtc);
    const finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v107-execution-closeout/v1" || row.runId !== v107Run
        || row.status !== "closed_no_complete_human_preview"
        || !["plan", "review", "controller", "terminalManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.previewTerminal, p.terminal) || row.operationSlotSpent !== true || row.localSlotSpent !== true
        || row.retryAllowed !== false || row.stagePass !== false
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostBuildUnchanged", "ownedBrowserScratchRemoved",
          "postExitOwnedRootRemoved", "operatorExitObserved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || row.disposal.operatorTerminalRootRemoved !== false || row.disposal.postExitRunProcessMatches !== 0
        || !["primaryFullEverReady", "secondaryAttemptObserved", "secondaryCoreEverReady", "desktopDelivery",
          "runnerOwnershipVerified", "runnerTerminalObserved", "requestTotalsKnown"].every(key => row.actual[key] === false)
        || !isV106Successor(prior) || !equal(prior.standingAttempt.previous, V106_PREVIOUS)
        || !equal(review.reviewedStandingAttempt, prior.standingAttempt)
        || !equal(prior.standingAttempt.changeEvidence, V107_ADMISSION) || !equal(prior.postV79Admission, V107_ADMISSION)
        || intent.schemaVersion !== "navia-hpreview-v106-successor-intent/v1" || !equal(intent.previous, V106_PREVIOUS)
        || !equal(intent.buildReview, V107_BUILD_REVIEW) || prior.runId !== v107Run || prior.authorizationId !== terminal.authorizationId
        || !v79TargetMatches(intent.dual, { runId: prior.runId, authorizationId: prior.authorizationId,
          latestStartUtc: prior.limits.latestAdmissibleStartAtUtc, sessionStopUtc: prior.limits.sessionStopAtUtc,
          cleanupByUtc: prior.limits.parentCleanupDeadlineUtc, deleteByUtc: prior.deleteByUtc }, prior.rootBinding.basename)
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || strictQualification?.sourceSha256 !== previousExecutionPins[V99_STRICT_SOURCE]
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || prior.sourceBuildBinding.sourceReview !== row.sourceFreeze.path
        || prior.sourceBuildBinding.sourceReviewSha256 !== row.sourceFreeze.sha256
        || !v106ExecutionPinsMatch(previousPinProof, previousExecutionPins, prior.sourceBuildBinding.sourcePinCount)
        || ![terminal, controller].every(value => value.runId === v107Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, null, p.terminalManifest)
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.failureCode !== "HPREVIEW_OPERATION_CLEANUP_FAILED" || row.actual.publicFailureCode !== terminal.failureCode
        || terminal.ownedRootRemoved !== false || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedger.mediaTask !== 0 || row.actual.mediaTaskStarts !== 0
        || terminal.actionLedger.providerCall !== 0 || row.actual.ledgerProviderCalls !== 0
        || terminal.resourceFacts.runnerOwnershipVerified !== false || terminal.resourceFacts.terminalObserved !== false
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.exitCode !== row.actual.controllerExitCode
        || controller.rootAbsent !== false || controller.productTerminal !== false || controller.stagePass !== false
        || controller.custodyDisposal !== "no_bridge_disposal" || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v107LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !v79TargetMatches(intent.local, oldLocal, oldLocal.rootBasename)
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V106_CLOSEOUT.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== V106_CLOSEOUT.sha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(strictQualification.finishedAtMs < runTime(oldLocal.runId)
          && runTime(oldLocal.runId) <= utc(localReceipt.startedAtUtc)
          && utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v107Run) && runTime(v107Run) <= originalDebitAtMs
          && originalDebitAtMs <= utc(intent.dual.latestStartUtc) && originalDebitAtMs < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, preparedAtMs, finishedAtMs, originalDebitAtMs,
      buildReview, previousPinProof, previousExecutionPins, strictQualification, strictQualificationRef: row.strictSyntheticQualification };
  } catch { return null; }
}

export function readClosedV108PreviewBasis(closeout, read) {
  try {
    const p = V108_PREVIOUS;
    if (!equal(closeout, V108_CLOSEOUT)) return null;
    const row = readExact(read, closeout);
    const { previewOperation: prior } = readExact(read, p.plan);
    const review = readExact(read, p.review), intent = readExact(read, V108_ADMISSION);
    const buildReview = readExact(read, V108_BUILD_REVIEW);
    const terminal = readExact(read, p.terminal), controller = readExact(read, p.controller);
    const proof = prior.browserQualification;
    if (!equal(proof, row.localQualification) || !equal(proof.receipt, p.localQualification)) return null;
    const oldLocal = readExact(read, proof.plan), localReview = readExact(read, proof.review);
    const localReceipt = readExact(read, proof.receipt), observer = readExact(read, p.browserObserver);
    const { sourcePins: previousExecutionPins } = readExact(read, row.sourceFreeze);
    const previousPinProof = readV107SnapshotPinProof(row.proof, read, buildReview, V107_SCOPE);
    const strictQualification = readV107StrictQualification(row.strictSyntheticQualification, read);
    const manifestMatches = (entry, name, binding) => {
      const bytes = Buffer.from(`${entry.sha256}  ${entry.path.split("/").at(-1)}\n`);
      return bytes.equals(read(binding ?? ref(entry.path.replace(/[^/]+$/, name), hash(bytes))));
    };
    const originalDebitAtMs = utc(row.originalDebitUtc), preparedAtMs = utc(controller.finishedAtUtc);
    const finishedAtMs = utc(row.disposal?.verifiedAtUtc);
    if (row.schemaVersion !== "navia-hpreview-v108-execution-closeout/v1" || row.runId !== v108Run
        || row.status !== "closed_no_complete_human_preview"
        || !["plan", "review", "controller", "terminalManifest"].every(key => equal(row[key], p[key]))
        || !equal(row.previewTerminal, p.terminal) || row.operationSlotSpent !== true || row.localSlotSpent !== true
        || row.retryAllowed !== false || row.stagePass !== false
        || row.graphRefusal !== null || row.graphRefusalManifest !== null
        || !["rootAbsent", "stagingAbsent", "stagedCredentialAbsent", "hostBuildUnchanged", "ownedBrowserScratchRemoved",
          "operatorTerminalRootRemoved", "operatorExitObserved", "withinOriginalCutoff"].every(key => row.disposal[key] === true)
        || row.disposal.postExitOwnedRootRemoved !== false || Object.hasOwn(row.disposal, "postExitRunProcessMatches")
        || !["secondaryCoreEverReady", "desktopDelivery", "desktopManifestVerified", "requestTotalsKnown"]
          .every(key => row.actual[key] === false)
        || !["preflightPassed", "primaryFullEverReady", "secondaryAttemptObserved", "runnerOwnershipVerified",
          "runnerTerminalObserved", "graphPublished"].every(key => row.actual[key] === true)
        || row.actual.graphOutboundRequests !== 1 || row.actual.mediaTaskStarts !== 2
        || row.actual.ledgerProviderCalls !== 3 || row.actual.controllerExitCode !== 1
        || row.actual.publicFailureCode !== "B6_CANDIDATE_SEQUENCER_FAILED"
        || row.actual.graphValidationStage !== null || row.actual.graphFailureClass !== null
        || !equal(row.actual.secondaryFirstRefusal, { stage: "source_qualification", category: "source_unavailable",
          qualificationEvidence: "valid", producerRefusal: { stage: "pending_proof", outcome: "refused",
            refusal: "pending_proof_observation_absent" } })
        || !isV107Successor(prior) || !equal(prior.standingAttempt.previous, V107_PREVIOUS)
        || !equal(review.reviewedStandingAttempt, prior.standingAttempt)
        || !equal(prior.standingAttempt.changeEvidence, V108_ADMISSION) || !equal(prior.postV79Admission, V108_ADMISSION)
        || intent.schemaVersion !== "navia-hpreview-v107-successor-intent/v1" || !equal(intent.previous, V107_PREVIOUS)
        || !equal(intent.buildReview, V108_BUILD_REVIEW) || prior.runId !== v108Run || prior.authorizationId !== terminal.authorizationId
        || !v79TargetMatches(intent.dual, { runId: prior.runId, authorizationId: prior.authorizationId,
          latestStartUtc: prior.limits.latestAdmissibleStartAtUtc, sessionStopUtc: prior.limits.sessionStopAtUtc,
          cleanupByUtc: prior.limits.parentCleanupDeadlineUtc, deleteByUtc: prior.deleteByUtc }, prior.rootBinding.basename)
        || prior.authoritySpend.slot !== 2 || prior.authoritySpend.effectSlot !== 1
        || !equal(prior.strictGraphRouting?.qualification, row.strictSyntheticQualification)
        || strictQualification?.sourceSha256 !== previousExecutionPins[V99_STRICT_SOURCE]
        || review.reviewedPlanSha256 !== p.plan.sha256 || review.strictGraphRoutingReviewed !== true
        || prior.sourceBuildBinding.sourceReview !== row.sourceFreeze.path
        || prior.sourceBuildBinding.sourceReviewSha256 !== row.sourceFreeze.sha256
        || !v107ExecutionPinsMatch(previousPinProof, previousExecutionPins, prior.sourceBuildBinding.sourcePinCount)
        || ![terminal, controller].every(value => value.runId === v108Run && value.planSha256 === p.plan.sha256)
        || !manifestMatches(p.terminal, null, p.terminalManifest)
        || terminal.schemaVersion !== "navia-hpreview-bounded-terminal/v6" || terminal.reviewSha256 !== p.review.sha256
        || terminal.preflightPassed !== true || terminal.operationSucceeded !== false || terminal.stagePass !== false
        || terminal.failureCode !== "B6_CANDIDATE_SEQUENCER_FAILED" || row.actual.publicFailureCode !== terminal.failureCode
        || terminal.ownedRootRemoved !== true || terminal.ownedBrowserScratchRemoved !== true
        || terminal.actionLedger.mediaTask !== 2 || row.actual.mediaTaskStarts !== 2
        || terminal.actionLedger.providerCall !== 3 || row.actual.ledgerProviderCalls !== 3
        || terminal.actionLedger.pngPublished !== 6
        || terminal.graphOutboundRequests !== 1 || terminal.previewPredicate.graphCompletions !== 1
        || !equal(terminal.graphOutcome, { terminal: "published", failureCode: null, cleanupState: "complete" })
        || terminal.previewPredicate.primaryFullEverReady !== true
        || terminal.previewPredicate.secondaryCoreEverReady !== false
        || terminal.previewPredicate.layoutDragged !== true || terminal.previewPredicate.layoutReopened !== true
        || terminal.resourceFacts.runnerOwnershipVerified !== true || terminal.resourceFacts.terminalObserved !== true
        || controller.schemaVersion !== "navia-hpreview-supervisor-exit/v2"
        || controller.lastPhase !== "runner_child_owned" || controller.reason !== "operator_exit_nonzero"
        || controller.operatorExitObserved !== true || controller.exitCode !== 1 || controller.exitCode !== row.actual.controllerExitCode
        || controller.rootAbsent !== true || controller.productTerminal !== false || controller.stagePass !== false
        || controller.custodyDisposal !== "no_bridge_disposal" || controller.finishedAtUtc !== row.finishedAtUtc
        || oldLocal.runId !== v108LocalRun || oldLocal.slot !== 1 || oldLocal.effectSlot !== 1
        || !v79TargetMatches(intent.local, oldLocal, oldLocal.rootBasename)
        || !["approval", "envelope"].every(key => equal(oldLocal.authority[key], prior.authoritySpend[key]))
        || oldLocal.previousCloseoutSha256 !== V107_CLOSEOUT.sha256
        || !equal(oldLocal.mountBinding, prior.sourceBuildBinding.buildMount) || !equal(oldLocal.browserIdentity, prior.browserIdentity)
        || localReview.planSha256 !== proof.plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReceipt.runId !== oldLocal.runId || localReceipt.planSha256 !== proof.plan.sha256 || localReceipt.exitCode !== 0
        || localReceipt.envelopeSha256 !== oldLocal.authority.envelope.sha256
        || localReceipt.previousCloseoutSha256 !== V107_CLOSEOUT.sha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => localReceipt[key] === prior.sourceBuildBinding[key])
        || !["exitObserved", "namespaceExited", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => localReceipt[key] === true)
        || !manifestMatches(p.localQualification, "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(p.browserObserver, "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: oldLocal.runId,
          planSha256: proof.plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(strictQualification.finishedAtMs < runTime(oldLocal.runId)
          && runTime(oldLocal.runId) <= utc(localReceipt.startedAtUtc)
          && utc(localReceipt.startedAtUtc) <= utc(localReceipt.finishedAtUtc)
          && utc(localReceipt.finishedAtUtc) < runTime(v108Run) && runTime(v108Run) <= originalDebitAtMs
          && originalDebitAtMs <= utc(intent.dual.latestStartUtc) && originalDebitAtMs < utc(terminal.finishedAtUtc)
          && utc(terminal.finishedAtUtc) <= preparedAtMs && preparedAtMs < finishedAtMs
          && finishedAtMs < utc(prior.deleteByUtc))) return null;
    return { prior, oldLocal, localReceipt, preparedAtMs, finishedAtMs, originalDebitAtMs,
      buildReview, previousPinProof, previousExecutionPins, strictQualification, strictQualificationRef: row.strictSyntheticQualification };
  } catch { return null; }
}

export function readClosedV105LocalOnlyBasis(closeout, read) {
  try {
    if (!equal(closeout, V105_CLOSEOUT)) return null;
    const row = readExact(read, closeout);
    const { plan, review, receipt } = row.localQualification;
    const local = readExact(read, plan), localReview = readExact(read, review);
    const qualification = readExact(read, receipt), observer = readExact(read, row.browserObserver);
    const intent = readExact(read, V105_ADMISSION), buildReview = readExact(read, V105_BUILD_REVIEW);
    const snapshotPinProof = readV104SnapshotPinProof(row.snapshotPinProof, read, buildReview);
    const historicalPins = readExact(read, row.dualFreezeDraft).sourcePins;
    const finishedAtMs = utc(row.atUtc);
    const manifestMatches = (entry, filename) => {
      const name = entry.path.split("/").at(-1);
      const bytes = Buffer.from(`${entry.sha256}  ${name}\n`);
      return bytes.equals(read(ref(entry.path.replace(/[^/]+$/, filename), hash(bytes))));
    };
    if (row.schemaVersion !== "navia-hpreview-v105-local-only-closeout/v1"
        || row.status !== "closed_local_qualified_dual_not_admitted" || !equal(row.predecessorCloseout, V105_PREVIOUS.closeout)
        || row.localSlotSpent !== true || row.dualSlotSpent !== false || row.envelopeClosed !== true || row.retryAllowed !== false
        || !equal(row.disposal, { dualDebitMarkersAbsent: 4, localRunDebitPresent: true, localRootAbsent: true,
          dualRootAbsent: true, stagingAbsent: true, stagedCredentialNeverCreated: true, hostBuildUnchanged: true })
        || !equal(row.actual, { disconnectedBrowserLaunches: 1, visibleDualStarts: 0, cookieReads: 0,
          providerCalls: 0, realMediaTasks: 0, desktopDelivery: false, stagePass: false })
        || intent.schemaVersion !== "navia-hpreview-v104-successor-intent/v1"
        || !equal(intent.previous, V104_PREVIOUS) || !equal(intent.buildReview, V105_BUILD_REVIEW)
        || !v79TargetMatches(intent.local, local, local.rootBasename)
        || row.qualifiedLocalRunId !== local.runId || row.dualDraftRunId !== intent.dual.runId
        || local.schemaVersion !== "navia-hpreview-standing-local-plan/v1" || local.slot !== 1 || local.effectSlot !== 1
        || local.previousCloseoutSha256 !== V104_PREVIOUS.controller.sha256
        || !equal(buildReview.build.buildMount, local.mountBinding)
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => buildReview.build[key] === local[key])
        || localReview.schemaVersion !== "navia-hpreview-standing-local-review/v1"
        || localReview.planSha256 !== plan.sha256 || localReview.result !== "IMPLEMENTATION_REVIEW_PASS"
        || localReview.independent !== true || localReview.liveActions !== false
        || localReview.reviewerAgentId !== row.independentReviewerAgentId
        || !v100ExecutionPinsMatch(snapshotPinProof, historicalPins, 64)
        || qualification.schemaVersion !== "navia-hpreview-standing-local-receipt/v1"
        || qualification.runId !== local.runId || qualification.planSha256 !== plan.sha256
        || qualification.envelopeSha256 !== local.authority.envelope.sha256
        || qualification.previousCloseoutSha256 !== local.previousCloseoutSha256
        || qualification.browserExecutableSha256 !== local.browserIdentity.executableSha256
        || !["extensionManifestSha256", "backgroundJsSha256"].every(key => qualification[key] === local[key])
        || qualification.exitCode !== 0 || qualification.launchAttempts !== 1
        || !["namespaceExited", "exitObserved", "browserClosed", "scratchRemoved", "ownedRootRemoved",
          "hostBuildUnchanged", "muted", "localPageVerified", "exactWorkerVerified"].every(key => qualification[key] === true)
        || !manifestMatches(receipt, "PAYLOAD_MANIFEST.sha256")
        || !manifestMatches(row.browserObserver, "BROWSER_OBSERVER.sha256")
        || !equal(observer, { schemaVersion: "navia-hpreview-local-browser-observer/v1", runId: local.runId,
          planSha256: plan.sha256, phase: "complete", outcome: "verified", failureCode: null, rootAbsent: true, exitObserved: true })
        || !(runTime(local.runId) <= utc(qualification.startedAtUtc)
          && utc(qualification.startedAtUtc) <= utc(qualification.finishedAtUtc)
          && utc(qualification.finishedAtUtc) <= utc(local.cleanupByUtc)
          && utc(qualification.finishedAtUtc) < runTime(intent.dual.runId)
          && runTime(intent.dual.runId) < finishedAtMs)) return null;
    return { row, local, qualification, intent, buildReview, finishedAtMs };
  } catch { return null; }
}

function readSnapshotPinProof(binding, read, review, path, version, scope, kind = "execution") {
  try {
    if (!reference(binding) || binding.path !== path) return null;
    const proof = readExact(read, binding);
    const hashes = ["executionPinsSha256", "reviewOnlyTestSha256", "extensionManifestSha256", "backgroundJsSha256"];
    const counts = ["sourcePinCount", "extensionFileCount", "contractFileCount"];
    const positive = ["positiveAccepted", "negativeRejected", "strictRuntimeLoadVerified", "temporarySnapshotRemoved"];
    const extra = version === "v109" ? ["buildReview"] : [];
    if (!exact(proof, ["schemaVersion", "approvalSha256", "closureUnresolved", "liveActions", ...hashes, ...counts, ...positive, ...extra])
        || proof.schemaVersion !== `navia-hpreview-${version}-${kind}-pin-proof/v1` || proof.approvalSha256 !== scope.sha256
        || proof.closureUnresolved !== 0 || proof.liveActions !== false
        || !positive.every(key => proof[key] === true) || !hashes.every(key => digest(proof[key]))
        || !counts.every(key => Number.isSafeInteger(proof[key]) && proof[key] > 0)
        || (version === "v109" && !reference(proof.buildReview))
        || !["extensionManifestSha256", "backgroundJsSha256", "extensionFileCount"].every(key => proof[key] === review?.build?.[key])
        || proof.reviewOnlyTestSha256 !== review.sourcePins?.[V100_REVIEW_ONLY_TEST]) return null;
    return proof;
  } catch { return null; }
}

export const readV100SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V100_SNAPSHOT_PIN_PROOF_PATH, "v101", V100_SCOPE);
export const readV101SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V101_SNAPSHOT_PIN_PROOF_PATH, "v102", V101_SCOPE);
export const readV102SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V102_SNAPSHOT_PIN_PROOF_PATH, "v103", V102_SCOPE);
export const readV103SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V103_SNAPSHOT_PIN_PROOF_PATH, "v104", V103_SCOPE);
export const readV104SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V104_SNAPSHOT_PIN_PROOF_PATH, "v105", V104_SCOPE);
export const readV105SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V105_SNAPSHOT_PIN_PROOF_PATH, "v106", V105_SCOPE);
export const readV106SnapshotPinProof = (binding, read, review) =>
  readSnapshotPinProof(binding, read, review, V106_SNAPSHOT_PIN_PROOF_PATH, "v107", V106_SCOPE);
export const readV107SnapshotPinProof = (binding, read, review, approval) =>
  readSnapshotPinProof(binding, read, review, V107_SNAPSHOT_PIN_PROOF_PATH, "v108", approval);
export const readV108SnapshotPinProof = (binding, read, review, approval) =>
  readSnapshotPinProof(binding, read, review, V108_SNAPSHOT_PIN_PROOF_PATH, "v109", approval);

export function v100ExecutionPinsMatch(proof, sourcePins, sourcePinCount) {
  return !!proof && !!sourcePins && sourcePinCount === proof.sourcePinCount
    && Object.keys(sourcePins).length === proof.sourcePinCount && !Object.hasOwn(sourcePins, V100_REVIEW_ONLY_TEST)
    && Object.values(sourcePins).every(digest)
    && hash(JSON.stringify(Object.fromEntries(Object.keys(sourcePins).sort().map(path => [path, sourcePins[path]])))) === proof.executionPinsSha256;
}

const executionTestPath = path => {
  const parts = path.split("/");
  const name = parts.pop();
  return parts.some(part => ["test", "tests", "__tests__", "__mocks__", "fixtures", "_fixtures"].includes(part))
    || /^(?:test_|conftest\.)|(?:^|[.-])(?:test|spec)\./u.test(name);
};

export function v105ExecutionPinPathsMatch(sourcePins) {
  return !!sourcePins && typeof sourcePins === "object" && !Array.isArray(sourcePins)
    && Object.keys(sourcePins).length === 64 && !Object.keys(sourcePins).some(executionTestPath);
}

export function v105ExecutionPinsMatch(proof, sourcePins, sourcePinCount) {
  return proof?.schemaVersion === "navia-hpreview-v106-execution-pin-proof/v1"
    && v105ExecutionPinPathsMatch(sourcePins) && v100ExecutionPinsMatch(proof, sourcePins, sourcePinCount);
}

export const v106ExecutionPinPathsMatch = v105ExecutionPinPathsMatch;
export function v106ExecutionPinsMatch(proof, sourcePins, sourcePinCount) {
  return proof?.schemaVersion === "navia-hpreview-v107-execution-pin-proof/v1"
    && v106ExecutionPinPathsMatch(sourcePins) && v100ExecutionPinsMatch(proof, sourcePins, sourcePinCount);
}

const v107ReviewedChanges = Object.freeze([
  "scripts/stage_b_b5_3/run_one_bvid.mjs",
  "scripts/stage_b_b5_3/lib/stage_a_diagnostics.mjs",
  "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
  "scripts/stage_b_b5_3/test/preview_closeout.node-test.mjs",
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
  "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
  V79_SUCCESSOR_OWNER,
  "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
  "scripts/verify_v3_execution_control.py",
  "scripts/verify_v3_stage_packet.py",
]);
export const v107ExecutionPinPathsMatch = v106ExecutionPinPathsMatch;
export function v107ExecutionPinsMatch(proof, sourcePins, sourcePinCount) {
  return proof?.schemaVersion === "navia-hpreview-v108-execution-pin-proof/v1"
    && v107ExecutionPinPathsMatch(sourcePins) && v100ExecutionPinsMatch(proof, sourcePins, sourcePinCount);
}

const v108ReviewedChanges = Object.freeze([
  "scripts/stage_b_b5_3/lib/preview_v79_successor.mjs",
  "scripts/stage_b_b5_3/lib/preview_authority_envelope.mjs",
  "scripts/stage_b_b5_3/qualify_post_v74_chromium.mjs",
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
  "scripts/stage_b_b5_3/test/post_v74_qualification.node-test.mjs",
  "scripts/stage_b_b5_3/test/bounded_human_preview_operation.node-test.mjs",
  "scripts/verify_v3_execution_control.py",
  "scripts/verify_v3_stage_packet.py",
  "scripts/test_verify_v3_execution_control.py",
  "scripts/tests/test_verify_v3_stage_packet.py",
]);
export const v108ExecutionPinPathsMatch = v106ExecutionPinPathsMatch;
export function v108ExecutionPinsMatch(proof, sourcePins, sourcePinCount) {
  return proof?.schemaVersion === "navia-hpreview-v109-execution-pin-proof/v1"
    && v108ExecutionPinPathsMatch(sourcePins) && v100ExecutionPinsMatch(proof, sourcePins, sourcePinCount);
}

export function readV99StrictQualification(binding, read) {
  return readStrictQualification(binding, read, "post-v99", V99_SCOPE);
}

export function readV107StrictQualification(binding, read) {
  return readStrictQualification(binding, read, "v107", V106_ENDPOINT_APPROVAL);
}

// The strict synthetic receipt is reused byte-for-byte from the previous
// generation. Reuse is not a new Provider proof: the same receipt, the same
// approval binding and the same failure classification apply.
export function readV108StrictQualification(binding, read) {
  return readStrictQualification(binding, read, "v107", V106_ENDPOINT_APPROVAL);
}

function readStrictQualification(binding, read, version, approval) {
  try {
    if (!reference(binding)) return null;
    const operationId = binding.path.split("/").at(-2);
    if (!new RegExp(`^hpreview-${version}-strict-synthetic-\\d{8}T\\d{6}Z$`).test(operationId)
        || binding.path !== `${evidence}/${operationId}/qualification.json`) return null;
    const receipt = readExact(read, binding);
    const positive = ["thinkingDisabled", "syntheticOnly", "toolAccepted", "projectedSchemaAccepted",
      "localSchemaAndEvidenceAccepted", "transportClosed", "qualified", "attemptAdmitted", "ownedRootRemoved"];
    const negative = ["rawResponsePersisted", "productionStateChanged"];
    if (!exact(receipt, ["schemaVersion", "operationId", "planSha256", "reviewSha256", "endpoint", "model", "requestSha256", "requestBytes", "sourceSha256",
      "approvalSha256", "httpDispatches", "adapterHttpAttempts", "upstreamHttpStatus", "finishedAtUtc", ...positive, ...negative])
        || receipt.schemaVersion !== `navia-hpreview-${version}-strict-qualification/v1`
        || receipt.operationId !== operationId || !digest(receipt.planSha256) || !digest(receipt.reviewSha256)
        || receipt.endpoint !== "https://api.deepseek.com/beta/chat/completions" || receipt.model !== "deepseek-flash"
        || !digest(receipt.requestSha256) || !digest(receipt.sourceSha256) || receipt.approvalSha256 !== approval.sha256
        || !Number.isSafeInteger(receipt.requestBytes) || receipt.requestBytes < 1
        || receipt.httpDispatches !== 1 || receipt.adapterHttpAttempts !== 1 || receipt.upstreamHttpStatus !== 200
        || !positive.every(key => receipt[key] === true) || !negative.every(key => receipt[key] === false)) return null;
    const finishedAtMs = utc(receipt.finishedAtUtc);
    return Number.isFinite(finishedAtMs) ? { ...receipt, finishedAtMs } : null;
  } catch { return null; }
}

function v97EnvelopeMatches({ read, authority, admission, spec, envelope, previous = V97_PREVIOUS,
  localCloseoutSha256 = previous.controller.sha256 }) {
  // Check the reviewed window at each planned target, without consulting or spending a live slot.
  const { envelope: envelopeRef, approval } = authority;
  const common = { envelopeBytes: read(envelopeRef), expectedSha256: envelopeRef.sha256,
    approvalBytes: read(approval), approvalSha256: approval.sha256, previousCloseoutVerified: true };
  return [["localQualification", spec.local, 1, localCloseoutSha256],
    ["dualPreview", spec.dual, 2, admission.sha256]].every(([effect, target, slot, previousCloseoutSha256]) => {
    const { rootBasename, ...intent } = target;
    return checkPreviewAuthorityEnvelope({ ...common, previousCloseoutSha256,
      now: Math.max(runTime(target.runId), utc(envelope.notBeforeUtc)),
      intent: { ...intent, effect, slot, effectSlot: 1, planSha256: admission.sha256, effects: envelope.allowedEffects[effect] } }).ok;
  });
}

function v102ControlMatches(current, expected) {
  return equal(current.postV102ObservedApproval, V102_SCOPE)
    && equal(current.postV102CausalResult, V102_CAUSAL_RESULT)
    && equal(current.v102PreviewCloseout, V102_PREVIOUS.closeout)
    && reference(expected.v99StrictQualification)
    && reference(expected.v102SnapshotPinProof) && expected.v102SnapshotPinProof.path === V102_SNAPSHOT_PIN_PROOF_PATH
    && V102_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function v103ControlMatches(current, expected) {
  return equal(current.postV103AdmissionApproval, V103_SCOPE)
    && equal(current.postV103SecondaryOfflineResult, V103_OFFLINE_RESULT)
    && equal(current.v103PreviewCloseout, V103_PREVIOUS.closeout)
    && reference(expected.v99StrictQualification)
    && reference(expected.v103SnapshotPinProof) && expected.v103SnapshotPinProof.path === V103_SNAPSHOT_PIN_PROOF_PATH
    && V103_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function v104ControlMatches(current, expected) {
  return equal(current.postV104AdmissionApproval, V104_SCOPE)
    && equal(current.postV104QualificationOfflineResult, V104_OFFLINE_RESULT)
    && equal(current.v104PreviewCloseout, V104_PREVIOUS.closeout)
    && reference(expected.v99StrictQualification)
    && reference(expected.v104SnapshotPinProof) && expected.v104SnapshotPinProof.path === V104_SNAPSHOT_PIN_PROOF_PATH
    && V104_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function v105ControlMatches(current, expected) {
  return v104ControlMatches(current, expected)
    && equal(current.v105LocalOnlyCloseout, V105_CLOSEOUT)
    && equal(current.postV105AdmissionApproval, V105_SCOPE)
    && reference(expected.v105SnapshotPinProof) && expected.v105SnapshotPinProof.path === V105_SNAPSHOT_PIN_PROOF_PATH
    && V105_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function v106ControlMatches(current, expected) {
  return equal(current.v106PreviewCloseout, V106_CLOSEOUT)
    && equal(current.postV106AdmissionApproval, V106_SCOPE)
    && reference(expected.v99StrictQualification) && reference(expected.v107StrictQualification)
    && !equal(expected.v99StrictQualification, expected.v107StrictQualification)
    && reference(expected.v106SnapshotPinProof) && expected.v106SnapshotPinProof.path === V106_SNAPSHOT_PIN_PROOF_PATH
    && V106_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function v107ControlMatches(current, expected) {
  return equal(current.v107PreviewCloseout, V107_CLOSEOUT)
    && equal(expected.postV107AdmissionApproval, V107_SCOPE)
    && reference(expected.v107StrictQualification)
    && reference(expected.v107SnapshotPinProof) && expected.v107SnapshotPinProof.path === V107_SNAPSHOT_PIN_PROOF_PATH
    && V107_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function readV107Successor({ control, admission, authority, read }) {
  const basis = readClosedV107PreviewBasis(control.v107PreviewCloseout, read);
  if (!basis || !v107ControlMatches(control, control)
      || !equal(control.v107StrictQualification, basis.strictQualificationRef)
      || !equal(control.v79MappingMaterial, V79_MAPPING_MATERIAL)
      || !verifyV79MappingMaterial(V79_MAPPING_MATERIAL, read)) return null;
  const scopeRef = control.postV107AdmissionApproval;
  const scope = readExact(read, scopeRef);
  const request = read(V107_REQUEST);
  if (!equal(scope, { schemaVersion: "navia-hpreview-post-v107-combined-approval/v1",
    scope: V107_REQUEST, predecessorCloseout: V107_CLOSEOUT, strictSyntheticQualification: basis.strictQualificationRef,
    offlineExternalActionsAllowed: false, activatesAnyOperation: false, conditionalExecutionApproved: true,
    finalIndependentReviewRequired: true }) || !Buffer.isBuffer(request) || hash(request) !== V107_REQUEST.sha256) return null;
  const { prior } = basis;
  const spec = readExact(read, admission);
  const envelope = readExact(read, authority.envelope), approval = readExact(read, authority.approval);
  if (!exact(spec, ["schemaVersion", "previous", "buildReview", "local", "dual"])
      || spec.schemaVersion !== "navia-hpreview-v107-successor-intent/v1" || !equal(spec.previous, V107_PREVIOUS)
      || envelope.decisionId !== `decision_${admission.sha256.slice(0, 32)}`
      || envelope.decisionId === `decision_${V107_ADMISSION.sha256.slice(0, 32)}`
      || approval.decision !== "approved" || approval.decisionId !== envelope.decisionId
      || !equal(envelope.maximumStarts, { total: 2, localQualification: 1, dualPreview: 1 })
      || !(basis.finishedAtMs < utc(envelope.notBeforeUtc))
      || ["envelope", "approval"].some(key => authority[key].sha256 === prior.authoritySpend[key].sha256)
      || !validTarget(spec.local, basis, envelope) || !validTarget(spec.dual, basis, envelope, true)
      || !(utc(spec.local.cleanupByUtc) < runTime(spec.dual.runId))
      || spec.local.rootBasename === spec.dual.rootBasename
      || !equal(envelope.allowedEffects, readExact(read, prior.authoritySpend.envelope).allowedEffects)
      || !v97EnvelopeMatches({ read, authority, admission, spec, envelope, previous: V107_PREVIOUS,
        localCloseoutSha256: V107_CLOSEOUT.sha256 })) return null;
  const review = readExact(read, spec.buildReview);
  const reviewPaths = [...new Set([...Object.keys(basis.buildReview.sourcePins), ...v107ReviewedChanges])];
  if (!exact(review, ["schemaVersion", "scope", "independent", "reviewerAgentId", "result", "liveActions", "sourcePins", "build"])
      || review.schemaVersion !== "navia-hpreview-v107-build-review/v1" || !equal(review.scope, scopeRef)
      || review.independent !== true || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId
      || review.result !== "OFFLINE_BUILD_READY" || review.liveActions !== false
      || !exact(review.sourcePins, reviewPaths)
      || !Object.entries(review.sourcePins).every(([path, pin]) => {
        if (!digest(pin) || (!v107ReviewedChanges.includes(path) && pin !== basis.buildReview.sourcePins[path])) return false;
        const bytes = read(ref(path, pin));
        return Buffer.isBuffer(bytes) && hash(bytes) === pin;
      })
      || review.sourcePins[V99_STRICT_SOURCE] !== basis.strictQualification.sourceSha256) return null;
  const { build } = review, oldBuild = prior.sourceBuildBinding;
  if (!exact(build, ["extensionFileCount", "extensionManifestSha256", "backgroundJsSha256", "buildMount"])
      || !["extensionFileCount", "extensionManifestSha256", "backgroundJsSha256"].every(key => build[key] === oldBuild[key])
      || !exact(build.buildMount, ["schemaVersion", "directoryIdentity"])
      || build.buildMount.schemaVersion !== "navia-hpreview-post-v74-build-mount/v1"
      || !exact(build.buildMount.directoryIdentity, ["uid", "dev", "ino"])
      || !Object.values(build.buildMount.directoryIdentity).every(value => Number.isSafeInteger(value) && value > 0)
      || equal(build.buildMount, oldBuild.buildMount)) return null;
  const snapshotPinProof = readV107SnapshotPinProof(control.v107SnapshotPinProof, read, review, scopeRef);
  const executionPins = Object.fromEntries(Object.entries(basis.previousExecutionPins).map(([path, pin]) =>
    [path, v107ReviewedChanges.includes(path) ? review.sourcePins[path] : pin]));
  if (snapshotPinProof?.contractFileCount !== basis.previousPinProof.contractFileCount
      || !v107ExecutionPinsMatch(snapshotPinProof, executionPins, 64)
      || !Object.entries(executionPins).every(([path, pin]) => {
        const bytes = read(ref(path, pin));
        return Buffer.isBuffer(bytes) && hash(bytes) === pin;
      })) return null;
  return { ...basis, spec, build, envelope, previous: V107_PREVIOUS, postV107: true, snapshotPinProof,
    reviewedSourcePins: review.sourcePins, executionPins,
    strictReviewedPins: Object.fromEntries(V99_STRICT_REVIEWED_OWNERS.map(path => [path, review.sourcePins[path]])),
    observedExecutionPins: Object.fromEntries(V104_OBSERVED_EXECUTION_PATHS.map(path => [path, review.sourcePins[path]])) };
}

function v108OperatorMigrationMatches(migration, review) {
  if (!exact(migration, ["schemaVersion", "package", "coordinate", "decidedAtUtc", "approvedBy", "previousOperator",
    "newOperator", "newOperatorRole", "migrationKind", "authorityBasis", "frozenRecordsUnchanged", "frozenRecordsNote",
    "scope", "notAuthorized", "externalActionsAllowed", "externalActionsNote", "requiresIndependentReview",
    "independentReviewRequiredBefore", "activation", "invariants", "operatorAttributionBinding",
    "registrationDecisions", "machineBinding", "stagePass", "formalStagePassClaimed"])) return false;
  if (migration.schemaVersion !== "navia-hpreview-operator-role-migration/v1"
      || migration.previousOperator !== "Codex" || migration.newOperator !== "ClaudeCode"
      || migration.newOperatorRole !== V108_OPERATOR_ROLE
      || migration.migrationKind !== "explicit_role_migration" || migration.approvedBy !== "user"
      || migration.externalActionsAllowed !== false || migration.stagePass !== false
      || migration.formalStagePassClaimed !== false || migration.frozenRecordsUnchanged !== true
      || migration.requiresIndependentReview !== true) return false;
  const binding = migration.operatorAttributionBinding;
  if (!exact(binding, ["rule", "requiredOn", "requiredFields", "operatorRoleValue", "migrationBindingShape",
    "frozenUserAuthorizationsUnchanged", "frozenUserAuthorizationsNote", "legacyGenerationsUnchanged"])) return false;
  if (binding.rule !== "operator_field_change_requires_bound_migration_record"
      || binding.operatorRoleValue !== V108_OPERATOR_ROLE
      || !["operatorRole", "operatorRoleMigration"].every(field => binding.requiredFields.includes(field))
      || !["navia-preview-standing-user-decision/v1", "navia-preview-authority-envelope/v1"]
        .every(schema => binding.requiredOn.includes(schema))
      || !exact(binding.migrationBindingShape, ["path", "sha256"])
      || binding.migrationBindingShape.path !== V108_OPERATOR_MIGRATION.path
      || binding.migrationBindingShape.sha256 !== "self"
      || !equal(binding.frozenUserAuthorizationsUnchanged, V108_FROZEN_USER_AUTHORIZATIONS)) return false;
  const decisions = migration.registrationDecisions;
  // The harness list is an ordered array, so it is compared by ordered deep
  // equality. The object-only key-set helper can never accept an array.
  if (!equal(decisions.allowedHarnessFiles, V108_ALLOWED_HARNESS_FILES)
      || decisions.productSourceChangesAllowed !== false
      || !Array.isArray(decisions.allowedTestFiles) || !decisions.allowedTestFiles.length) return false;
  if (!exact(migration.machineBinding, ["controlKey", "reviewControlKey", "stagePacketKeys"])
      || migration.machineBinding.controlKey !== "postV108OperatorRoleMigration"
      || migration.machineBinding.reviewControlKey !== "postV108OperatorRoleMigrationReview"
      || !["postV108OperatorRoleMigration", "postV108OperatorRoleMigrationReview"]
        .every(key => migration.machineBinding.stagePacketKeys.includes(key))) return false;
  if (!exact(review, ["schemaVersion", "reviewed", "scope", "independent", "reviewerAgentId", "result", "liveActions",
    "externalActions", "stagePass", "checks", "conclusion"])) return false;
  return review.schemaVersion === "navia-hpreview-operator-role-migration-scope-review/v1"
    && equal(review.reviewed, V108_OPERATOR_MIGRATION) && equal(review.scope, V108_REQUEST)
    && review.independent === true && typeof review.reviewerAgentId === "string" && !!review.reviewerAgentId
    && review.result === "OFFLINE_SCOPE_READY" && review.liveActions === false
    && review.externalActions === 0 && review.stagePass === false
    && Array.isArray(review.checks) && review.checks.length > 0
    && review.checks.every(check => exact(check, ["id", "result"]) && typeof check.id === "string" && !!check.id
      && ["pass", "not_applicable"].includes(check.result))
    && typeof review.conclusion === "string" && !!review.conclusion;
}

function v108ControlMatches(current, expected) {
  return equal(current.v108PreviewCloseout, V108_CLOSEOUT)
    && equal(current.postV108AdmissionApproval, V108_SCOPE)
    && equal(current.postV108OperatorRoleMigration, V108_OPERATOR_MIGRATION)
    && equal(current.postV108OperatorRoleMigrationReview, V108_OPERATOR_MIGRATION_REVIEW)
    && reference(expected.v108StrictQualification)
    && equal(expected.v108StrictQualification, expected.v107StrictQualification)
    && reference(expected.v108SnapshotPinProof) && expected.v108SnapshotPinProof.path === V108_SNAPSHOT_PIN_PROOF_PATH
    && V108_CONTROL_KEYS.every(key => equal(current[key], expected[key]));
}

function readV108Successor({ control, admission, authority, read }) {
  const basis = readClosedV108PreviewBasis(control.v108PreviewCloseout, read);
  if (!basis || !v108ControlMatches(control, control)
      || !equal(control.v108StrictQualification, basis.strictQualificationRef)
      || !equal(control.v107StrictQualification, basis.strictQualificationRef)
      || !equal(control.v79MappingMaterial, V79_MAPPING_MATERIAL)
      || !verifyV79MappingMaterial(V79_MAPPING_MATERIAL, read)) return null;
  const scopeRef = control.postV108AdmissionApproval;
  const scope = readExact(read, scopeRef);
  const request = read(V108_REQUEST);
  if (!equal(scope, { schemaVersion: "navia-hpreview-post-v108-combined-approval/v1",
    scope: V108_REQUEST, predecessorCloseout: V108_CLOSEOUT, strictSyntheticQualification: basis.strictQualificationRef,
    operatorRoleMigration: V108_OPERATOR_MIGRATION,
    offlineExternalActionsAllowed: false, activatesAnyOperation: false, conditionalExecutionApproved: true,
    finalIndependentReviewRequired: true }) || !Buffer.isBuffer(request) || hash(request) !== V108_REQUEST.sha256) return null;
  const { prior } = basis;
  const spec = readExact(read, admission);
  const envelope = readExact(read, authority.envelope), approval = readExact(read, authority.approval);
  const migration = readExact(read, V108_OPERATOR_MIGRATION);
  const migrationReview = readExact(read, V108_OPERATOR_MIGRATION_REVIEW);
  if (!exact(spec, ["schemaVersion", "previous", "buildReview", "local", "dual"])
      || spec.schemaVersion !== "navia-hpreview-v108-successor-intent/v1" || !equal(spec.previous, V108_PREVIOUS)
      || envelope.decisionId !== `decision_${admission.sha256.slice(0, 32)}`
      || envelope.decisionId === `decision_${V108_ADMISSION.sha256.slice(0, 32)}`
      || approval.decision !== "approved" || approval.decisionId !== envelope.decisionId
      || !equal(envelope.maximumStarts, { total: 2, localQualification: 1, dualPreview: 1 })
      || !(basis.finishedAtMs < utc(envelope.notBeforeUtc))
      || ["envelope", "approval"].some(key => authority[key].sha256 === prior.authoritySpend[key].sha256)
      || !validTarget(spec.local, basis, envelope) || !validTarget(spec.dual, basis, envelope, true)
      || !(utc(spec.local.cleanupByUtc) < runTime(spec.dual.runId))
      || spec.local.rootBasename === spec.dual.rootBasename
      || !equal(envelope.allowedEffects, readExact(read, prior.authoritySpend.envelope).allowedEffects)
      || envelope.operatorRole !== V108_OPERATOR_ROLE || !equal(envelope.operatorRoleMigration, V108_OPERATOR_MIGRATION)
      || approval.operatorRole !== V108_OPERATOR_ROLE || !equal(approval.operatorRoleMigration, V108_OPERATOR_MIGRATION)
      || !v108OperatorMigrationMatches(migration, migrationReview)
      || !v97EnvelopeMatches({ read, authority, admission, spec, envelope, previous: V108_PREVIOUS,
        localCloseoutSha256: V108_CLOSEOUT.sha256 })) return null;
  const review = readExact(read, spec.buildReview);
  const inheritedPins = readExact(read, V108_INHERITED_SOURCE_PLAN).sourcePins ?? {};
  const reviewPaths = [...new Set([...Object.keys(basis.buildReview.sourcePins), ...v108ReviewedChanges])];
  if (!exact(review, ["schemaVersion", "scope", "independent", "reviewerAgentId", "result", "liveActions", "sourcePins", "build"])
      || equal(spec.buildReview, V108_BUILD_REVIEW)
      || review.schemaVersion !== "navia-hpreview-v108-build-review/v1" || !equal(review.scope, scopeRef)
      || review.independent !== true || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId
      || review.result !== "OFFLINE_BUILD_READY" || review.liveActions !== false
      || !exact(review.sourcePins, reviewPaths)
      || !Object.entries(review.sourcePins).every(([path, pin]) => {
        if (!digest(pin)) return false;
        if (V108_INHERITED_SOURCE_PATHS.includes(path)) {
          if (pin !== inheritedPins[path]) return false;
        } else if (!v108ReviewedChanges.includes(path) && pin !== basis.buildReview.sourcePins[path]) return false;
        const bytes = read(ref(path, pin));
        return Buffer.isBuffer(bytes) && hash(bytes) === pin;
      })
      || review.sourcePins[V99_STRICT_SOURCE] !== basis.strictQualification.sourceSha256) return null;
  const { build } = review, oldBuild = prior.sourceBuildBinding;
  if (!exact(build, ["extensionFileCount", "extensionManifestSha256", "backgroundJsSha256", "buildMount",
        "rebuildReproduction"])
      || !Number.isSafeInteger(build.extensionFileCount) || build.extensionFileCount <= 0
      || !digest(build.extensionManifestSha256) || !digest(build.backgroundJsSha256)
      || !exact(build.rebuildReproduction, ["command", "rebuiltFileCount", "rebuiltManifestSha256",
        "rebuiltBackgroundJsSha256", "reproduced"])
      || typeof build.rebuildReproduction.command !== "string" || !build.rebuildReproduction.command
      || build.rebuildReproduction.rebuiltFileCount !== build.extensionFileCount
      || build.rebuildReproduction.rebuiltManifestSha256 !== build.extensionManifestSha256
      || build.rebuildReproduction.rebuiltBackgroundJsSha256 !== build.backgroundJsSha256
      || build.rebuildReproduction.reproduced !== true
      || !exact(build.buildMount, ["schemaVersion", "directoryIdentity"])
      || build.buildMount.schemaVersion !== "navia-hpreview-post-v74-build-mount/v1"
      || !exact(build.buildMount.directoryIdentity, ["uid", "dev", "ino"])
      || !Object.values(build.buildMount.directoryIdentity).every(value => Number.isSafeInteger(value) && value > 0)
      || equal(build.buildMount, oldBuild.buildMount)) return null;
  const snapshotPinProof = readV108SnapshotPinProof(control.v108SnapshotPinProof, read, review, scopeRef);
  const executionPins = Object.fromEntries(Object.entries(basis.previousExecutionPins).map(([path, pin]) =>
    [path, v108ReviewedChanges.includes(path) ? review.sourcePins[path]
      : V108_INHERITED_SOURCE_PATHS.includes(path) ? inheritedPins[path] : pin]));
  if (snapshotPinProof?.contractFileCount !== basis.previousPinProof.contractFileCount
      || !equal(snapshotPinProof?.buildReview, spec.buildReview)
      || !v108ExecutionPinsMatch(snapshotPinProof, executionPins, 64)
      || !Object.entries(executionPins).every(([path, pin]) => {
        const bytes = read(ref(path, pin));
        return Buffer.isBuffer(bytes) && hash(bytes) === pin;
      })) return null;
  return { ...basis, spec, build, envelope, previous: V108_PREVIOUS, postV108: true, snapshotPinProof,
    reviewedSourcePins: review.sourcePins, executionPins, inheritedSourcePins: inheritedPins,
    strictReviewedPins: Object.fromEntries(V99_STRICT_REVIEWED_OWNERS.map(path => [path, review.sourcePins[path]])),
    observedExecutionPins: Object.fromEntries(V104_OBSERVED_EXECUTION_PATHS.map(path => [path, review.sourcePins[path]])) };
}

function v106ScopeMatches({ control, scope, endpoint, basis, read, review, strictQualification, inheritedStrictQualification, envelope, spec }) {
  const scopeBytes = read(scope.scope);
  const previousStrict = basis.prior.strictGraphRouting.qualification;
  const allowedChanges = new Set([...Object.keys(scope.baselineSourcePins), ...Object.keys(endpoint.baselineSourcePins)]);
  return v106ControlMatches(control, control)
    && scope.schemaVersion === "navia-hpreview-post-v106-admission-approval/v1"
    && scope.decision === "\u6279\u51c6\u7ee7\u7eed" && equal(scope.endpointApproval, V106_ENDPOINT_APPROVAL)
    && equal(scope.allowedProductFiles, []) && equal(scope.predecessorCloseout, V106_CLOSEOUT)
    && Buffer.isBuffer(scopeBytes) && hash(scopeBytes) === scope.scope.sha256
    && endpoint.schemaVersion === "navia-hpreview-post-v106-endpoint-approval/v1"
    && endpoint.decision === scope.decision && equal(endpoint.scope, scope.scope)
    && equal(endpoint.predecessorCloseout, V106_CLOSEOUT) && equal(endpoint.priorQualification, previousStrict)
    && equal(control.v99StrictQualification, previousStrict) && !!inheritedStrictQualification && !!strictQualification
    && endpoint.change === "strict_system_prompt_only" && endpoint.activatesAnyOperation === false
    && equal(endpoint.allowedProductFiles, [V99_STRICT_SOURCE])
    && equal(endpoint.allowedTestFiles, [V100_REVIEW_ONLY_TEST])
    && endpoint.finalIndependentReviewRequired === true
    && equal(endpoint.effectPolicy, { strictSyntheticProviderMaximum: 1, strictSyntheticMediaMaximum: 0,
      strictSyntheticCookieMaximum: 0, disconnectedChromiumMaximum: 1, dualPreviewMaximum: 1,
      primaryFamilyRequestsMaximum: 8, primaryGraphMaximum: 1, secondaryFamilyRequestsMaximum: 8,
      secondaryGraphMaximum: 0, retries: 0, reserve: 0, substitutions: 0 })
    && Object.entries({ ...scope.baselineSourcePins, ...endpoint.baselineSourcePins })
      .every(([path, pin]) => basis.buildReview.sourcePins[path] === pin)
    && Object.entries(basis.buildReview.sourcePins)
      .every(([path, pin]) => allowedChanges.has(path) || review.sourcePins?.[path] === pin)
    && review.sourcePins?.[V99_STRICT_SOURCE] === v107PromptSha256
    && review.sourcePins?.[V100_REVIEW_ONLY_TEST] === v107ReviewOnlyTestSha256
    && inheritedStrictQualification.sourceSha256 === endpoint.baselineSourcePins[V99_STRICT_SOURCE]
    && strictQualification.sourceSha256 !== inheritedStrictQualification.sourceSha256
    && strictQualification.requestSha256 !== inheritedStrictQualification.requestSha256
    && basis.finishedAtMs < strictQualification.finishedAtMs
    && strictQualification.finishedAtMs < Math.min(utc(envelope.notBeforeUtc), runTime(spec.local.runId))
    && equal(envelope.allowedEffects, readExact(read, basis.prior.authoritySpend.envelope).allowedEffects);
}

function v105ScopeDocumentMatches(read, binding) {
  if (!reference(binding) || binding.path !== `${design}/242-hpreview-after-v105-admission-request.md`) return false;
  const bytes = read(binding);
  return Buffer.isBuffer(bytes) && hash(bytes) === binding.sha256;
}

export const V102_OBSERVED_EXECUTION_PATHS = Object.freeze([
  "scripts/stage_b_b5_3/lib/stage_a_causal_trace.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs",
]);
const V103_OBSERVED_EXECUTION_PATHS = Object.freeze([...V102_OBSERVED_EXECUTION_PATHS,
  "scripts/stage_b_b5_3/lib/human_preview.mjs", "scripts/stage_b_b5_3/lib/preview_closeout.mjs",
  "scripts/stage_b_b5_3/bounded_human_preview_operation.mjs",
]);
const V104_OBSERVED_EXECUTION_PATHS = Object.freeze([...V103_OBSERVED_EXECUTION_PATHS,
  "scripts/stage_b_b5_3/lib/secondary_qualification.mjs",
  "services/local-runtime/navia_runtime/modules/media_companion/acquisition/downloaders/yt_dlp.py",
]);

export function readV79Successor({ control, admission, authority, read, postV80 = false, postV81 = false, postV82 = false, postV83 = false, postV84 = false, postV85 = false, postV86 = false, postV87 = false, postV88 = false, postV89 = false, postV90 = false, postV91 = false, postV92 = false, postV93 = false, postV94 = false, postV95 = false, postV96 = false, postV97 = false, postV98 = false, postV99 = false, postV100 = false, postV101 = false, postV102 = false, postV103 = false, postV104 = false, postV105 = false, postV106 = false, postV107 = false, postV108 = false }) {
  try {
    if (postV108) {
      if ([postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90,
        postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101,
        postV102, postV103, postV104, postV105, postV106, postV107].some(Boolean)) return null;
      return readV108Successor({ control, admission, authority, read });
    }
    if (postV107) {
      if ([postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90,
        postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101,
        postV102, postV103, postV104, postV105, postV106].some(Boolean)) return null;
      return readV107Successor({ control, admission, authority, read });
    }
    if ([postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106].filter(Boolean).length > 1) return null;
    const usesV104Basis = postV104 || postV105;
    const later = postV80 || postV81 || postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94 || postV95 || postV96 || postV97 || postV98 || postV99 || postV100 || postV101 || postV102 || postV103 || usesV104Basis || postV106;
    const previous = postV106 ? V106_PREVIOUS : postV105 ? V105_PREVIOUS : postV104 ? V104_PREVIOUS : postV103 ? V103_PREVIOUS : postV102 ? V102_PREVIOUS : postV101 ? V101_PREVIOUS : postV100 ? V100_PREVIOUS : postV99 ? V99_PREVIOUS : postV98 ? V98_PREVIOUS : postV97 ? V97_PREVIOUS : postV96 ? V96_PREVIOUS : postV95 ? V95_PREVIOUS : postV94 ? V94_PREVIOUS : postV93 ? V93_PREVIOUS : postV92 ? V92_PREVIOUS : postV91 ? V91_PREVIOUS : postV90 ? V90_PREVIOUS : postV89 ? V89_PREVIOUS : postV88 ? V88_PREVIOUS : postV87 ? V87_PREVIOUS : postV86 ? V86_PREVIOUS : postV85 ? V85_PREVIOUS : postV84 ? V84_PREVIOUS : postV83 ? V83_PREVIOUS : postV82 ? V82_PREVIOUS : postV81 ? V81_PREVIOUS : postV80 ? V80_PREVIOUS : V79_PREVIOUS;
    const scopeRef = postV106 ? V106_SCOPE : postV105 ? V105_SCOPE : postV104 ? V104_SCOPE : postV103 ? V103_SCOPE : postV102 ? V102_SCOPE : postV101 ? V101_SCOPE : postV100 ? V100_SCOPE : postV99 ? V99_SCOPE : postV98 ? V98_SCOPE : postV97 ? V97_SCOPE : postV96 ? V96_SCOPE : postV95 ? V95_SCOPE : postV94 ? V94_SCOPE : postV93 ? V93_SCOPE : postV92 ? V92_SCOPE : postV91 ? V91_SCOPE : postV90 ? V90_SCOPE : postV89 ? V89_SCOPE : postV88 ? V88_SCOPE : postV87 ? V87_SCOPE : postV86 ? V86_SCOPE : postV85 ? V85_SCOPE : postV84 ? V84_SCOPE : postV83 ? V83_SCOPE : postV82 ? V82_SCOPE : postV81 ? V81_SCOPE : postV80 ? V80_SCOPE : V79_SCOPE;
    const version = postV106 ? "v106" : postV105 ? "v105" : postV104 ? "v104" : postV103 ? "v103" : postV102 ? "v102" : postV101 ? "v101" : postV100 ? "v100" : postV99 ? "v99" : postV98 ? "v98" : postV97 ? "v97" : postV96 ? "v96" : postV95 ? "v95" : postV94 ? "v94" : postV93 ? "v93" : postV92 ? "v92" : postV91 ? "v91" : postV90 ? "v90" : postV89 ? "v89" : postV88 ? "v88" : postV87 ? "v87" : postV86 ? "v86" : postV85 ? "v85" : postV84 ? "v84" : postV83 ? "v83" : postV82 ? "v82" : postV81 ? "v81" : postV80 ? "v80" : "v79";
    const basis = postV106 ? readClosedV106PreviewBasis(control.v106PreviewCloseout, read)
      : usesV104Basis ? readClosedV104PreviewBasis(control.v104PreviewCloseout, read) : postV103 ? readClosedV103PreviewBasis(control.v103PreviewCloseout, read) : postV102 ? readClosedV102PreviewBasis(control.v102PreviewCloseout, read) : postV101 ? readClosedV101PreviewBasis(control.v101PreviewCloseout, read) : postV100 ? readClosedV100PreviewBasis(control.v100PreviewCloseout, read) : postV99 ? readClosedV99PreviewBasis(control.v99PreviewCloseout, read) : postV98 ? readClosedV98PreviewBasis(control.v98PreviewCloseout, read)
      : postV97 ? readClosedV97PreviewBasis(control.v97PreviewCloseout, read)
      : postV96 ? readClosedV96PreviewBasis(control.v96PreviewCloseout, read)
      : postV95 ? readClosedV95PreviewBasis(control.v95PreviewCloseout, read)
      : postV94 ? readClosedV94PreviewBasis(control.v94PreviewCloseout, read)
      : postV93 ? readClosedV93PreviewBasis(control.v93PreviewCloseout, read)
      : postV92 ? readClosedV92PreviewBasis(control.v92PreviewCloseout, read)
      : postV91 ? readClosedV91PreviewBasis(control.v91PreviewCloseout, read)
      : postV90 ? readClosedV90PreviewBasis(control.v90PreviewCloseout, read)
      : postV89 ? readClosedV89PreviewBasis(control.v89PreviewCloseout, read)
      : postV88 ? readClosedV88LocalObserverBasis(control.v88PreviewCloseout, read)
      : postV87 ? readClosedV87LocalObserverBasis(control.v87PreviewCloseout, read)
      : postV86 ? readClosedV86PreviewBasis(control.v86PreviewCloseout, read)
      : postV85 ? readClosedV85PreviewBasis(control.v85PreviewCloseout, read)
      : postV84 ? readClosedV84PreviewBasis(control.v84PreviewCloseout, read)
      : postV83 ? readClosedV83PreviewBasis(control.v83PreviewCloseout, read)
      : postV82 ? readClosedV82LocalOnlyBasis(control.v82LocalOnlyPreviewCloseout, read)
      : postV81 ? readClosedV81PreviewBasis(control.v81DualPreviewCloseout, read)
      : postV80 ? readClosedV80PreviewBasis(control.v80DualPreviewCloseout, read)
      : readClosedV79PreviewBasis(control.v79DualPreviewCloseout, read);
    if (!basis || !equal(control.v79MappingMaterial, V79_MAPPING_MATERIAL)
        || !verifyV79MappingMaterial(V79_MAPPING_MATERIAL, read)) return null;
    const { prior } = basis;
    const v105 = postV105 ? readClosedV105LocalOnlyBasis(control.v105LocalOnlyCloseout, read) : null;
    if (postV105 && (!v105 || !v105ControlMatches(control, control)
        || !equal(control.v104SnapshotPinProof, v105.row.snapshotPinProof)
        || !(basis.finishedAtMs < runTime(v105.local.runId)))) return null;
    const freshnessBasis = v105 ? { ...basis, finishedAtMs: v105.finishedAtMs } : basis;
    const spec = readExact(read, admission);
    const envelope = readExact(read, authority.envelope);
    const oldDecisionId = postV102 || postV103 || usesV104Basis || postV106 ? `decision_${prior.postV79Admission.sha256.slice(0, 32)}`
      : readExact(read, (postV87 || postV88 ? basis.oldLocal.authority : prior.authoritySpend).envelope).decisionId;
    const approval = readExact(read, authority.approval);
    if (postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94 || postV95 || postV96) {
      if (!equal(control.hpreviewStandingUserDirection, V82_STANDING_DIRECTION)) return null;
      const direction = readExact(read, V82_STANDING_DIRECTION);
      if (!equal(direction.predecessorCloseout, V82_PREVIOUS.controller)
          || !(utc(direction.startsAtUtc) <= utc(envelope.notBeforeUtc)
            && utc(envelope.expiresAtUtc) <= utc(direction.expiresAtUtc))) return null;
    }
    if (!exact(spec, ["schemaVersion", "previous", "buildReview", "local", "dual", ...(postV105 ? ["localOnlyCloseout"] : [])])
        || spec.schemaVersion !== `navia-hpreview-${version}-successor-intent/v1` || !equal(spec.previous, previous)
        || (postV105 && !equal(spec.localOnlyCloseout, V105_CLOSEOUT))
        || envelope.decisionId !== `decision_${admission.sha256.slice(0, 32)}`
        || envelope.decisionId === oldDecisionId
        || approval.decision !== "approved" || approval.decisionId !== envelope.decisionId
        || !equal(envelope.maximumStarts, { total: 2, localQualification: 1, dualPreview: 1 })
        || !(freshnessBasis.finishedAtMs < utc(envelope.notBeforeUtc))
        || ["envelope", "approval"].some(key => authority[key].sha256 === (postV87 || postV88 ? basis.oldLocal.authority : prior.authoritySpend)[key].sha256)
        || (v105 && (envelope.decisionId === `decision_${V105_ADMISSION.sha256.slice(0, 32)}`
          || ["envelope", "approval"].some(key => authority[key].sha256 === v105.local.authority[key].sha256)))
        || !validTarget(spec.local, freshnessBasis, envelope) || !validTarget(spec.dual, freshnessBasis, envelope, true)
        || (later && !(runTime(prior.runId) < runTime(spec.local.runId)))
        || ((postV87 || postV88) && !(runTime(basis.oldLocal.runId) < runTime(spec.local.runId)))
        || !(runTime(spec.local.runId) < runTime(spec.dual.runId))
        || ((postV81 || postV82 || postV83 || postV84 || postV85 || postV86 || postV87 || postV88 || postV89 || postV90 || postV91 || postV92 || postV93 || postV94 || postV95 || postV96 || postV97 || postV98 || postV99 || postV100 || postV101 || postV102 || postV103 || usesV104Basis || postV106) && !(utc(spec.local.cleanupByUtc) < runTime(spec.dual.runId)))
        || spec.local.rootBasename === spec.dual.rootBasename) return null;
    const review = readExact(read, spec.buildReview);
    const scope = readExact(read, scopeRef);
    const endpoint = postV106 ? readExact(read, V106_ENDPOINT_APPROVAL) : null;
    const snapshotProofRequired = postV100 || postV101 || postV102 || postV103 || usesV104Basis || postV106;
    const strictQualificationRequired = postV99 || snapshotProofRequired;
    const inheritedStrictQualification = strictQualificationRequired ? readV99StrictQualification(control.v99StrictQualification, read) : null;
    const strictQualification = postV106 ? readV107StrictQualification(control.v107StrictQualification, read) : inheritedStrictQualification;
    const v102PreviousReviewPins = postV102 ? readExact(read, V102_BUILD_REVIEW).sourcePins : null;
    const v103Offline = postV103 ? readExact(read, V103_OFFLINE_RESULT) : null;
    const v103InheritedPins = postV103
      ? { ...readExact(read, V103_BUILD_REVIEW).sourcePins, ...v103Offline.acceptedSources } : null;
    const v104Offline = usesV104Basis ? readExact(read, V104_OFFLINE_RESULT) : null;
    const v104InheritedPins = postV104
      ? { ...readExact(read, V104_BUILD_REVIEW).sourcePins, ...v104Offline.acceptedSources } : null;
    const v99ReviewPaths = postV106
      ? [...new Set([...Object.keys(basis.buildReview.sourcePins), ...Object.keys(scope.baselineSourcePins),
        ...Object.keys(endpoint.baselineSourcePins)])]
      : postV105
      ? [...new Set([...Object.keys(v105.buildReview.sourcePins), ...Object.keys(scope.baselineSourcePins)])]
      : postV104
      ? [...new Set([...Object.keys(v104InheritedPins), ...Object.keys(scope.baselineSourcePins)])]
      : postV103
      ? [...new Set([...Object.keys(v103InheritedPins), ...Object.keys(scope.baselineSourcePins)])]
      : postV102
      ? [...new Set([...Object.keys(v102PreviousReviewPins), ...Object.keys(scope.baselineSourcePins)])]
      : strictQualificationRequired
      ? [...new Set([...readExact(read, V97_SCOPE).sourceReviewPaths, layoutTest,
        ...Object.keys((snapshotProofRequired ? readExact(read, V99_SCOPE) : scope).baselineSourcePins),
        ...(postV101 ? Object.keys(readExact(read, V100_SCOPE).baselineSourcePins) : []),
        ...(snapshotProofRequired ? Object.keys(scope.baselineSourcePins) : [])])] : null;
    const snapshotPinProof = postV106 ? readV106SnapshotPinProof(control.v106SnapshotPinProof, read, review)
      : postV105 ? readV105SnapshotPinProof(control.v105SnapshotPinProof, read, review)
      : postV104 ? readV104SnapshotPinProof(control.v104SnapshotPinProof, read, review)
      : postV103 ? readV103SnapshotPinProof(control.v103SnapshotPinProof, read, review)
      : postV102 ? readV102SnapshotPinProof(control.v102SnapshotPinProof, read, review)
      : postV101 ? readV101SnapshotPinProof(control.v101SnapshotPinProof, read, review)
      : postV100 ? readV100SnapshotPinProof(control.v100SnapshotPinProof, read, review) : null;
    if (postV101) {
      if (!equal(control.postV101ConditionalApproval, V101_SCOPE)
          || !equal(control.postV101OfflineResult, V101_OFFLINE_RESULT)
          || !equal(scope.reviewedOfflineResult, V101_OFFLINE_RESULT)) return null;
      const offline = readExact(read, V101_OFFLINE_RESULT);
      if (offline.status !== "reviewed_offline_ready" || !equal(offline.predecessor, previous.closeout)
          || !equal(offline.nextAdmissionRequest, scope.scope) || offline.review?.independent !== true
          || offline.review.result !== "OFFLINE_READY" || offline.realOperationActivated !== false
          || ["scripts/stage_b_b5_3/lib/human_preview.mjs", "scripts/stage_b_b5_3/run_one_bvid.mjs",
            "scripts/stage_b_b5_3/test/human_preview.node-test.mjs"].some(path =>
            review.sourcePins?.[path] !== offline.acceptedSourcePins[path])) return null;
    }
    if (postV102) {
      if (!v102ControlMatches(control, control) || !equal(scope.causalResult, V102_CAUSAL_RESULT)
          || !equal(scope.allowedProductFiles, []) || scope.schemaVersion !== "navia-hpreview-post-v102-observed-scope/v1"
          || !Object.entries(v102PreviousReviewPins).every(([path, pin]) =>
            Object.hasOwn(scope.baselineSourcePins, path) || review.sourcePins?.[path] === pin)
          // The prior scope supplies policy amounts only; this operation needs its own envelope and decision.
          || !equal(envelope.allowedEffects, readExact(read, V101_SCOPE).conditionalEffects)) return null;
      const causal = readExact(read, V102_CAUSAL_RESULT);
      if (causal.schemaVersion !== "navia-hpreview-post-v102-causal-result/v1"
          || !equal(causal.predecessor, previous.closeout) || causal.review?.independent !== true
          || causal.review.result !== "READY_TEST_ONLY" || causal.externalActions !== 0
          || causal.productionBehaviorChanged !== false || causal.historicalTrigger !== "unknown"
          || causal.realOperationActivated !== false || causal.stagePass !== false) return null;
    }
    if (postV103) {
      if (!v103ControlMatches(control, control)
          || scope.schemaVersion !== "navia-hpreview-post-v103-admission-approval/v1"
          || !equal(scope.reviewedOfflineResult, V103_OFFLINE_RESULT) || !equal(scope.allowedProductFiles, [])
          || !equal(scope.scope, v103Offline.nextAdmissionRequest)
          || v103Offline.schemaVersion !== "navia-hpreview-post-v103-secondary-offline-result/v1"
          || v103Offline.status !== "reviewed_offline_diagnostic_ready"
          || !equal(v103Offline.predecessor, previous.closeout)
          || v103Offline.independentReview?.independent !== true || v103Offline.independentReview.result !== "READY"
          || v103Offline.historicalSecondaryFirstFailure !== "unknown" || v103Offline.productBehaviorChanged !== false
          || v103Offline.externalActions !== 0 || v103Offline.realOperationActivated !== false
          || v103Offline.ownedStagedBuildRemoved !== true || v103Offline.stagePass !== false
          // Approved wiring may replace its exact baseline paths; all other pins retain the latest reviewed bytes.
          || !Object.entries(v103InheritedPins).every(([path, pin]) =>
            Object.hasOwn(scope.baselineSourcePins, path) || review.sourcePins?.[path] === pin)
          || !equal(envelope.allowedEffects, readExact(read, prior.authoritySpend.envelope).allowedEffects)) return null;
    }
    if (usesV104Basis) {
      const offlinePinProof = readSnapshotPinProof(v104Offline.qualificationPinProof, read, v105?.buildReview ?? review,
        `${design}/242-hpreview-post-v104-qualification-pin-proof.json`, "post-v104", v104Offline.approval, "qualification");
      if (!v104ControlMatches(control, control)
          || scope.schemaVersion !== `navia-hpreview-post-${version}-admission-approval/v1`
          || !equal(scope.reviewedOfflineResult, V104_OFFLINE_RESULT)
          || !equal(scope.allowedProductFiles, [])
          || (postV105 ? scope.decision !== "\u6279\u51c6\u7ee7\u7eed"
            || !equal(scope.localOnlyCloseout, V105_CLOSEOUT) || !v105ScopeDocumentMatches(read, scope.scope)
            : !equal(scope.scope, v104Offline.nextAdmissionRequest))
          || v104Offline.schemaVersion !== "navia-hpreview-post-v104-qualification-offline-result/v1"
          || v104Offline.status !== "reviewed_offline_reuse_fix_ready"
          || !equal(v104Offline.predecessor, previous.closeout)
          || v104Offline.independentReview?.independent !== true || v104Offline.independentReview.result !== "READY"
          || v104Offline.historicalSecondaryFirstProducerStage !== "unknown"
          || v104Offline.qualificationOrReadinessRelaxed !== false
          || v104Offline.externalActions !== 0 || v104Offline.realOperationActivated !== false
          || v104Offline.ownedStagedBuildRemoved !== true || v104Offline.stagePass !== false
          || offlinePinProof?.sourcePinCount !== 64 || snapshotPinProof?.sourcePinCount !== offlinePinProof.sourcePinCount
          || snapshotPinProof.contractFileCount !== offlinePinProof.contractFileCount
          // The new proof binds the wired bytes; only approved wiring paths may replace reviewed pins.
          || !Object.entries(v105?.buildReview.sourcePins ?? v104InheritedPins).every(([path, pin]) =>
            Object.hasOwn(scope.baselineSourcePins, path) || review.sourcePins?.[path] === pin)
          || !equal(envelope.allowedEffects, readExact(read, prior.authoritySpend.envelope).allowedEffects)) return null;
    }
    if (postV106 && (!v106ScopeMatches({ control, scope, endpoint, basis, read, review, strictQualification, inheritedStrictQualification, envelope, spec })
        || snapshotPinProof?.sourcePinCount !== 64
        || snapshotPinProof.contractFileCount !== basis.previousPinProof.contractFileCount)) return null;
    if (snapshotProofRequired && (!snapshotPinProof || !strictQualification || !equal(scope.predecessorCloseout, previous.closeout)
        || ((postV102 || postV103 || usesV104Basis || postV106) ? scope.externalActionsMaximum !== 0 : scope.offlineExternalActionsAllowed !== false)
        || scope.activatesAnyOperation !== false
        || scope.finalIndependentReviewRequired !== true
        || (!(postV102 || postV103 || usesV104Basis || postV106) && !equal(scope.strictSyntheticQualification, control.v99StrictQualification))
        || !equal(prior.strictGraphRouting?.qualification, control.v99StrictQualification)
        || review.sourcePins?.[V99_STRICT_SOURCE] !== strictQualification.sourceSha256
        || (postV105 && !(strictQualification.finishedAtMs < Math.min(utc(envelope.notBeforeUtc), runTime(spec.local.runId))))
        || !v97EnvelopeMatches({ read, authority, admission, spec, envelope, previous,
          localCloseoutSha256: postV106 ? V106_CLOSEOUT.sha256 : postV105 ? V105_CLOSEOUT.sha256 : undefined }))) return null;
    if (postV99 && (!strictQualification || !equal(scope.predecessorCloseout, V99_PREVIOUS.closeout)
        || scope.offlineExternalActionsAllowed !== false || scope.activatesAnyOperation !== false
        || scope.finalIndependentReviewRequired !== true
        || strictQualification.sourceSha256 === scope.baselineSourcePins[V99_STRICT_SOURCE]
        || review.sourcePins?.[V99_STRICT_SOURCE] !== strictQualification.sourceSha256
        || !(basis.finishedAtMs < strictQualification.finishedAtMs
          && strictQualification.finishedAtMs < Math.min(runTime(spec.local.runId), utc(envelope.notBeforeUtc)))
        || !v97EnvelopeMatches({ read, authority, admission, spec, envelope, previous }))) return null;
    if (postV97 && (!v97ScopeMatches(scope, read)
        || !v97EnvelopeMatches({ read, authority, admission, spec, envelope }))) return null;
    if (postV98 && (!equal(scope.predecessor, V98_PREVIOUS.closeout)
        || scope.status !== "offline_behavior_ready_fresh_admission_pending"
        || scope.independentReview?.independent !== true || scope.independentReview?.result !== "READY"
        || scope.actual?.liveAdmissionActivated !== false || scope.actual?.stagePass !== false
        || !exact(scope.sourcePins, [layoutHarness, layoutTest])
        || ![layoutHarness, layoutTest].every(path => scope.sourcePins[path] === review.sourcePins?.[path]
          && scope.sourcePins[path] !== basis.oldLocal.sourcePins[path])
        || !v97ScopeMatches(readExact(read, V97_SCOPE), read)
        || !v97EnvelopeMatches({ read, authority, admission, spec, envelope, previous }))) return null;
    if (postV96) {
      if (!equal(scope.predecessor, previous) || !equal(scope.approval, V96_OFFLINE_CLOSEOUT)
          || scope.status !== "offline_proposal_not_live_authority" || scope.doNotExecute !== true) return null;
      const offline = readExact(read, V96_OFFLINE_CLOSEOUT);
      if (offline.status !== "offline_ready_no_live_admission" || offline.actual.realOperationActivated !== false
          || offline.actual.realProviderCalls !== 0 || offline.actual.visibleWindows !== 0
          || offline.actual.stagePass !== false || offline.sourceReview !== "READY_FOR_OFFLINE_STATIC_SIGNOFF") return null;
    }
    if (postV95) {
      const recovery = readExact(read, scope.approval);
      if (!equal(scope.approval, ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v96-provider-recovery-user-report.json", "05a9bf4b955e6a908ec48565256991099aa6046d023591dcef1637d9ac791a66"))
          || recovery.status !== "user_reported_recovery_not_measured" || recovery.sameLockedProvider !== true
          || !equal(recovery.previousCloseout, previous.closeout) || recovery.activatesLiveOperation !== false) return null;
    }
    if (postV94) {
      const approval = readExact(read, scope.approval);
      if (!equal(scope.approval, ref("docs/active/project/design/gc-stage-c-visual-workspace/242-hpreview-v95-prompt-refreeze-user-decision.json", "f0156ea53223fa33c30b86de59b2dfee4e9506a95f9a8aa798910165bc9fb61a"))
          || approval.decision !== "approved_prompt_only_refreeze"
          || !equal(approval.previousCloseout, previous.closeout) || approval.activatesLiveOperation !== false) return null;
    }
    const oldBuild = prior.sourceBuildBinding;
    if (!exact(review, ["schemaVersion", "scope", "independent", "reviewerAgentId", "result", "liveActions", "sourcePins", "build"])
        || review.schemaVersion !== `navia-hpreview-${version}-build-review/v1` || !equal(review.scope, scopeRef)
        || review.independent !== true || typeof review.reviewerAgentId !== "string" || !review.reviewerAgentId
        || review.result !== "OFFLINE_BUILD_READY" || review.liveActions !== false
        || !exact(review.sourcePins, strictQualificationRequired ? v99ReviewPaths
          : postV98 ? [...readExact(read, V97_SCOPE).sourceReviewPaths, layoutTest]
          : postV97 ? scope.sourceReviewPaths
          : Object.keys(later ? scope.proposedBaselinePins : scope.lanes.productContinuity.baselinePins))
        || !Object.entries(review.sourcePins).every(([path, sha256]) => {
          const bytes = digest(sha256) ? read({ path, sha256 }) : null;
          return Buffer.isBuffer(bytes) && hash(bytes) === sha256;
        })
        || !exact(review.build, ["extensionFileCount", "extensionManifestSha256", "backgroundJsSha256", "buildMount"])
        || !Number.isSafeInteger(review.build.extensionFileCount) || review.build.extensionFileCount < 1
        || !digest(review.build.extensionManifestSha256) || !digest(review.build.backgroundJsSha256)
        || ((postV102 || postV103 || usesV104Basis || postV106) && !["extensionFileCount", "extensionManifestSha256", "backgroundJsSha256"]
          .every(key => review.build[key] === oldBuild[key]))
        || (!later && review.build.extensionManifestSha256 === oldBuild.extensionManifestSha256)
        || !exact(review.build.buildMount, ["schemaVersion", "directoryIdentity"])
        || review.build.buildMount.schemaVersion !== "navia-hpreview-post-v74-build-mount/v1"
        || !exact(review.build.buildMount.directoryIdentity, ["uid", "dev", "ino"])
        || !Object.values(review.build.buildMount.directoryIdentity).every(n => Number.isSafeInteger(n) && n > 0)
        || equal(review.build.buildMount, oldBuild.buildMount)
        || (v105 && equal(review.build.buildMount, v105.local.mountBinding))
        || ((postV87 || postV88) && equal(review.build.buildMount, basis.oldLocal.mountBinding))) return null;
    return { ...basis, spec, build: review.build, envelope, previous, postV80, postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104,
      ...(postV105 ? { postV105, v105 } : {}),
      ...(postV106 ? { postV106, inheritedStrictQualification, inheritedStrictQualificationRef: control.v99StrictQualification,
        reviewedSourcePins: review.sourcePins } : {}),
      ...(postV98 ? { layoutProofPins: scope.sourcePins } : {}),
      ...(strictQualificationRequired ? { strictQualification, strictQualificationRef: postV106 ? control.v107StrictQualification : control.v99StrictQualification,
        strictReviewedPins: Object.fromEntries(V99_STRICT_REVIEWED_OWNERS.map(path => [path, review.sourcePins[path]])) } : {}),
      ...(snapshotProofRequired ? { snapshotPinProof } : {}),
      ...((postV102 || postV103 || usesV104Basis || postV106) ? { observedExecutionPins: Object.fromEntries(
        (usesV104Basis || postV106 ? V104_OBSERVED_EXECUTION_PATHS : postV103 ? V103_OBSERVED_EXECUTION_PATHS : V102_OBSERVED_EXECUTION_PATHS).map(path => [path, review.sourcePins[path]])) } : {}) };
  } catch { return null; }
}

export function v79BuildMatches(build, binding) {
  return Object.keys(build).every(key => equal(build[key], binding?.[key]));
}

export function v79LocalPlanMatches(successor, plan) {
  const { build, prior, spec } = successor;
  const previousCloseoutSha256 = successor.postV108 ? V108_CLOSEOUT.sha256 : successor.postV107 ? V107_CLOSEOUT.sha256 : successor.postV106 ? V106_CLOSEOUT.sha256 : successor.postV105 ? V105_CLOSEOUT.sha256
    : (successor.previous ?? V79_PREVIOUS).controller.sha256;
  return plan.slot === 1 && plan.effectSlot === 1 && v79TargetMatches(spec.local, plan, plan.rootBasename)
    && plan.previousCloseoutSha256 === previousCloseoutSha256
    && equal(plan.browserIdentity, prior.browserIdentity)
    && equal(plan.mountBinding, build.buildMount)
    && plan.extensionManifestSha256 === build.extensionManifestSha256 && plan.backgroundJsSha256 === build.backgroundJsSha256
    && (!successor.postV108 || v108LocalPlanPinsMatch(successor, plan.sourcePins))
    && (!successor.postV107 || v107LocalPlanPinsMatch(successor, plan.sourcePins))
    && (!successor.postV106 || (Object.entries(successor.oldLocal.sourcePins).every(([path, pin]) =>
      path === `${design}/242-hpreview-v106-dual-static-projection.json`
        ? !Object.hasOwn(plan.sourcePins ?? {}, path)
        : plan.sourcePins?.[path] === (successor.reviewedSourcePins[path] ?? pin))
      && digest(plan.sourcePins?.[`${design}/242-hpreview-v107-dual-static-projection.json`])
      && v106ExecutionPinsMatch(successor.snapshotPinProof, Object.fromEntries(
        Object.keys(successor.previousExecutionPins).map(path => [path, plan.sourcePins?.[path]])), 64)))
    && (!(successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || (plan.sourcePins?.[V99_STRICT_SOURCE] === successor.strictQualification?.sourceSha256
      && [layoutHarness, layoutTest].every(path => digest(plan.sourcePins?.[path]))))
    && (!(successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || (plan.sourcePins?.[V100_REVIEW_ONLY_TEST] === successor.snapshotPinProof.reviewOnlyTestSha256
      && V99_STRICT_REVIEWED_OWNERS.every(path => plan.sourcePins?.[path] === successor.strictReviewedPins[path])))
    && (!(successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || Object.entries(successor.observedExecutionPins)
      .every(([path, pin]) => digest(pin) && plan.sourcePins?.[path] === pin))
    && (!successor.postV98 || [layoutHarness, layoutTest].every(path =>
      digest(successor.layoutProofPins?.[path]) && plan.sourcePins?.[path] === successor.layoutProofPins[path]))
    && (!(successor.postV91 || successor.postV92 || successor.postV93 || successor.postV94 || successor.postV95 || successor.postV96 || successor.postV97 || successor.postV98 || successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || digest(plan.sourcePins?.["scripts/stage_b_b5_3/lib/candidate_flow.mjs"]))
    && (!(successor.postV92 || successor.postV93 || successor.postV94 || successor.postV95 || successor.postV96 || successor.postV97 || successor.postV98 || successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || digest(plan.sourcePins?.["scripts/stage_b_b5_3/bounded_human_preview_bridge.mjs"]))
    && (!(successor.postV93 || successor.postV94 || successor.postV95 || successor.postV96 || successor.postV97 || successor.postV98 || successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || ["scripts/stage_b_b5_3/run_one_bvid.mjs", "scripts/stage_b_b5_3/lib/preview_closeout.mjs"]
      .every(path => digest(plan.sourcePins?.[path])))
    && (!(successor.postV94 || successor.postV95 || successor.postV96 || successor.postV97 || successor.postV98 || successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || successor.postV104 || successor.postV105) || ["scripts/stage_b_b5_3/lib/execution_closure.mjs",
      "services/local-runtime/navia_runtime/modules/media_companion/comprehension/concept_graph_contracts.py"]
      .every(path => digest(plan.sourcePins?.[path])))
    && digest(plan.sourcePins?.[V79_SUCCESSOR_OWNER]);
}

function v107LocalPlanPinsMatch(successor, pins) {
  const predecessorProjection = `${design}/242-hpreview-v107-dual-static-projection.json`;
  const projection = `${design}/242-hpreview-v108-dual-static-projection.json`;
  return !!pins && !Object.hasOwn(pins, predecessorProjection) && digest(pins[projection])
    && Object.entries(successor.oldLocal.sourcePins).every(([path, pin]) => path === predecessorProjection
      || pins[path] === (successor.reviewedSourcePins[path] ?? pin))
    && Object.entries(successor.executionPins).every(([path, pin]) => pins[path] === pin);
}

function v108LocalPlanPinsMatch(successor, pins) {
  const predecessorProjection = `${design}/242-hpreview-v108-dual-static-projection.json`;
  const projection = `${design}/242-hpreview-v109-dual-static-projection.json`;
  return !!pins && !Object.hasOwn(pins, predecessorProjection) && digest(pins[projection])
    && Object.entries(successor.oldLocal.sourcePins).every(([path, pin]) => path === predecessorProjection
      || pins[path] === (successor.reviewedSourcePins[path] ?? successor.inheritedSourcePins?.[path] ?? pin))
    && Object.entries(successor.executionPins).every(([path, pin]) => pins[path] === pin);
}

export function verifyV79PredecessorDebit({ successor, read, priorIntent, store, storeIdentity }) {
  const usesV104Basis = successor.postV104 || successor.postV105;
  if (successor.postV106 || successor.postV107 || successor.postV108) {
    const { prior, oldLocal } = successor;
    const previous = successor.postV108 ? V108_PREVIOUS : successor.postV107 ? V107_PREVIOUS : V106_PREVIOUS;
    return priorIntent?.effect === "dualPreview" && priorIntent.planSha256 === previous.plan.sha256
      && priorIntent.runId === prior.runId && priorIntent.authorizationId === prior.authorizationId
      && priorIntent.slot === prior.authoritySpend.slot && priorIntent.effectSlot === prior.authoritySpend.effectSlot
      && priorIntent.latestStartUtc === prior.limits.latestAdmissibleStartAtUtc
      && priorIntent.sessionStopUtc === prior.limits.sessionStopAtUtc
      && priorIntent.cleanupByUtc === prior.limits.parentCleanupDeadlineUtc && priorIntent.deleteByUtc === prior.deleteByUtc
      && verifyConsumedPredecessorDebit({ successor, read, priorIntent, store, storeIdentity }, true)
      && v80LocalLineageMatches({ store, storeIdentity, postV105: !successor.postV107 && !successor.postV108,
        postV106: successor.postV107 && !successor.postV108, postV107: successor.postV108,
        planSha256: prior.browserQualification.plan.sha256, deleteByUtc: oldLocal.deleteByUtc });
  }
  if (successor.postV92) return verifyQualifiedButUndispatchedDebit({ successor, read, store, storeIdentity },
    V91_PREVIOUS, { postV91: true });
  if (successor.postV88) return verifyV88LocalOnlyDebit({ successor, read, priorIntent, store, storeIdentity });
  if (successor.postV87) return verifyV87LocalOnlyDebit({ successor, read, priorIntent, store, storeIdentity });
  if (successor.postV82) return verifyV82LocalOnlyDebit({ successor, read, store, storeIdentity });
  if (successor.postV83 || successor.postV84 || successor.postV85 || successor.postV86 || successor.postV89 || successor.postV90 || successor.postV91 || successor.postV93 || successor.postV94 || successor.postV95 || successor.postV96 || successor.postV97 || successor.postV98 || successor.postV99 || successor.postV100 || successor.postV101 || successor.postV102 || successor.postV103 || usesV104Basis) {
    const { prior, oldLocal } = successor;
    const previous = usesV104Basis ? V104_PREVIOUS : successor.postV103 ? V103_PREVIOUS : successor.postV102 ? V102_PREVIOUS : successor.postV101 ? V101_PREVIOUS : successor.postV100 ? V100_PREVIOUS : successor.postV99 ? V99_PREVIOUS : successor.postV98 ? V98_PREVIOUS : successor.postV97 ? V97_PREVIOUS : successor.postV96 ? V96_PREVIOUS : successor.postV95 ? V95_PREVIOUS : successor.postV94 ? V94_PREVIOUS : successor.postV93 ? V93_PREVIOUS : successor.postV91 ? V91_PREVIOUS : successor.postV90 ? V90_PREVIOUS : successor.postV89 ? V89_PREVIOUS : successor.postV86 ? V86_PREVIOUS : successor.postV85 ? V85_PREVIOUS : successor.postV84 ? V84_PREVIOUS : V83_PREVIOUS;
    return priorIntent?.effect === "dualPreview" && priorIntent.planSha256 === previous.plan.sha256
      && priorIntent.runId === prior.runId && priorIntent.authorizationId === prior.authorizationId
      && priorIntent.slot === prior.authoritySpend.slot && priorIntent.effectSlot === prior.authoritySpend.effectSlot
      && priorIntent.latestStartUtc === prior.limits.latestAdmissibleStartAtUtc
      && priorIntent.sessionStopUtc === prior.limits.sessionStopAtUtc
      && priorIntent.cleanupByUtc === prior.limits.parentCleanupDeadlineUtc && priorIntent.deleteByUtc === prior.deleteByUtc
      && verifyConsumedPredecessorDebit({ successor, read, priorIntent, store, storeIdentity }, true)
      && v80LocalLineageMatches({ store, storeIdentity, postV82: successor.postV83, postV83: successor.postV84, postV84: successor.postV85, postV85: successor.postV86, postV88: successor.postV89, postV89: successor.postV90, postV90: successor.postV91, postV92: successor.postV93, postV93: successor.postV94, postV94: successor.postV95, postV95: successor.postV96, postV96: successor.postV97, postV97: successor.postV98, postV98: successor.postV99, postV99: successor.postV100, postV100: successor.postV101, postV101: successor.postV102, postV102: successor.postV103, postV103: usesV104Basis,
        planSha256: prior.browserQualification.plan.sha256, deleteByUtc: oldLocal.deleteByUtc })
      && (!successor.postV105 || verifyV105LocalOnlyDebit({ successor, read, store, storeIdentity }));
  }
  if (successor.postV81 && !v81PriorIntentMatches(successor.prior, priorIntent)) return false;
  return verifyConsumedPredecessorDebit({ successor, read, priorIntent, store, storeIdentity }, successor.postV80 || successor.postV81);
}

function verifyV82LocalOnlyDebit({ successor, read, store = previewAttemptStorePath(), storeIdentity }) {
  return verifyQualifiedButUndispatchedDebit({ successor, read, store, storeIdentity }, V81_PREVIOUS, { postV81: true });
}

function verifyV105LocalOnlyDebit({ successor, read, store, storeIdentity }) {
  const { v105 } = successor;
  return !!v105 && verifyQualifiedButUndispatchedDebit({ successor, read, store, storeIdentity },
    V104_PREVIOUS, { postV104: true }, {
      dualRunId: v105.intent.dual.runId, proof: v105.row.localQualification,
      oldLocal: v105.local, localReceipt: v105.qualification, finishedAtMs: v105.finishedAtMs,
    });
}

function verifyQualifiedButUndispatchedDebit({ successor, read, store = previewAttemptStorePath(), storeIdentity },
  ancestor, lineage, localOnly = null) {
  try {
    const { prior } = successor;
    const { oldLocal, localReceipt, finishedAtMs } = localOnly ?? successor;
    if (!equal(storeIdentity, prior.launcherBinding.attemptStoreIdentity)
        || !sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity)) return false;
    const { plan, review, receipt } = localOnly?.proof ?? prior.browserQualification;
    const authority = oldLocal.authority;
    const envelopeBytes = read(authority.envelope), approvalBytes = read(authority.approval);
    const execution = validateStandingLocalExecution({ planBytes: read(plan), reviewBytes: read(review),
      planSha256: plan.sha256, reviewSha256: review.sha256,
      authority: { references: authority, envelopeBytes, approvalBytes,
        expectedSha256: authority.envelope.sha256, approvalSha256: authority.approval.sha256 },
      previousCloseoutVerified: true, previousCloseoutSha256: ancestor.controller.sha256, now: utc(localReceipt.startedAtUtc) });
    const manifest = Buffer.from(`${receipt.sha256}  qualification.json\n`);
    const manifestPath = receipt.path.replace(/qualification\.json$/, "PAYLOAD_MANIFEST.sha256");
    if (!validateStandingLocalReceipt({ execution, receiptBytes: read(receipt),
      manifestBytes: read({ path: manifestPath, sha256: hash(manifest) }), receiptSha256: receipt.sha256,
      store, storeIdentity, now: finishedAtMs })
        || !v80LocalLineageMatches({ store, storeIdentity, ...lineage, planSha256: plan.sha256, deleteByUtc: oldLocal.deleteByUtc })) return false;
    return v82DualClaimsAbsent({ store, storeIdentity, runId: localOnly?.dualRunId ?? prior.runId,
      decisionId: parseStrictJson(envelopeBytes).decisionId, localReceiptSha256: receipt.sha256 });
  } catch { return false; }
}

export function v82DualClaimsAbsent({ store, storeIdentity, runId, decisionId, localReceiptSha256 }) {
  let directory;
  try {
    if (!/^gc-b6b-\d{8}T\d{6}Z$/.test(runId) || !/^decision_[a-f0-9]{32}$/.test(decisionId)
        || !digest(localReceiptSha256) || !sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity)) return false;
    const prefix = `hpreview-envelope-${decisionId}`;
    const claims = [runId, `${prefix}-total-2`, `${prefix}-dualPreview-1`, `${prefix}-after-${localReceiptSha256}`];
    directory = fs.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), storeIdentity)) return false;
    return claims.every(id => {
      try { fs.lstatSync(`/proc/self/fd/${directory}/${hash(id)}.attempt`); return false; }
      catch (error) { return error.code === "ENOENT"; }
    }) && sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity);
  } catch { return false; }
  finally { if (directory !== undefined) fs.closeSync(directory); }
}

export function verifyV81PredecessorDebit({ closeout, read, priorIntent, store, storeIdentity }) {
  try {
    const successor = readClosedV81PreviewBasis(closeout, read);
    if (!successor || !v81PriorIntentMatches(successor.prior, priorIntent)) return false;
    return verifyConsumedPredecessorDebit({ successor, read, priorIntent, store, storeIdentity }, true);
  } catch { return false; }
}

function v81PriorIntentMatches(prior, intent) {
  return intent?.effect === "dualPreview" && intent.runId === v81Run
    && intent.authorizationId === v81Authorization && intent.planSha256 === V81_PREVIOUS.plan.sha256
    && intent.slot === prior.authoritySpend.slot && intent.effectSlot === prior.authoritySpend.effectSlot
    && intent.latestStartUtc === prior.limits.latestAdmissibleStartAtUtc
    && intent.sessionStopUtc === prior.limits.sessionStopAtUtc
    && intent.cleanupByUtc === prior.limits.parentCleanupDeadlineUtc && intent.deleteByUtc === prior.deleteByUtc;
}

function verifyConsumedPredecessorDebit({ successor, read, priorIntent, store, storeIdentity }, requireLocalDebit) {
  const { prior, preparedAtMs } = successor;
  const { envelope, approval } = prior.authoritySpend;
  const authority = { store, storeIdentity,
    envelopeBytes: read(envelope), expectedSha256: envelope.sha256,
    approvalBytes: read(approval), approvalSha256: approval.sha256,
    previousCloseoutVerified: true };
  // For V103, V104, V106 and V107 the retained run debit supplies the original write
  // time. A terminal timestamp is not a launch.
  const usesV104Basis = successor.postV104 || successor.postV105;
  const debitAtMs = successor.postV103 || usesV104Basis || successor.postV106 || successor.postV107 || successor.postV108
    ? retainedDebitTime(store, storeIdentity, priorIntent) : preparedAtMs;
  if (!equal(storeIdentity, prior.launcherBinding.attemptStoreIdentity)
      || !(Number.isFinite(debitAtMs) && debitAtMs <= preparedAtMs)
      || ((successor.postV106 || successor.postV107 || successor.postV108) && (Math.floor(debitAtMs) !== successor.originalDebitAtMs
        || !(utc(successor.localReceipt.finishedAtUtc) < debitAtMs)))
      || (usesV104Basis && !(utc(successor.localReceipt.finishedAtUtc) < debitAtMs))
      || !previewAuthorityClaimMatches({
    ...authority, intent: priorIntent, now: debitAtMs, previousCloseoutSha256: prior.browserQualification.receipt.sha256,
  })) return false;
  if (!requireLocalDebit) return true;
  const { oldLocal: local, localReceipt } = successor;
  return previewAuthorityClaimMatches({ ...authority, now: utc(localReceipt.startedAtUtc),
    previousCloseoutSha256: local.previousCloseoutSha256,
    intent: { effect: "localQualification", planSha256: prior.browserQualification.plan.sha256,
      slot: local.slot, effectSlot: local.effectSlot, runId: local.runId, authorizationId: local.authorizationId,
      latestStartUtc: local.latestStartUtc, sessionStopUtc: local.sessionStopUtc, cleanupByUtc: local.cleanupByUtc,
      deleteByUtc: local.deleteByUtc,
      effects: { browser: 1, cookie: 0, provider: 0, publicMetadata: 0, sources: [], retries: 0 } },
  });
}

function retainedDebitTime(store = previewAttemptStorePath(), storeIdentity, intent) {
  let directory, marker;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity)) return null;
    directory = fs.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), storeIdentity)) return null;
    const runSha256 = hash(intent.runId);
    marker = fs.openSync(`/proc/self/fd/${directory}/${runSha256}.attempt`,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const stat = fs.fstatSync(marker);
    if (!stat.isFile() || stat.uid !== storeIdentity.uid || stat.nlink !== 1 || (stat.mode & 0o777) !== 0o600
        || stat.size < 1 || stat.size > 2048 || stat.mtimeMs !== stat.ctimeMs
        || !equal(parseStrictJson(fs.readFileSync(marker)), {
          schemaVersion: "navia-preview-attempt/v1", runSha256, authorizationSha256: hash(intent.authorizationId),
          planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc,
        })) return null;
    return sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity) ? stat.ctimeMs : null;
  } catch { return null; }
  finally {
    if (marker !== undefined) fs.closeSync(marker);
    if (directory !== undefined) fs.closeSync(directory);
  }
}

// The dual slot requires a local receipt from the same envelope. Reserving
// its predecessor independently of the decision ID fences both effects.
const v80LineageIdentity = `hpreview-after-v80-local-${V80_PREVIOUS.controller.sha256}`;
const v81LineageIdentity = `hpreview-after-v81-local-${V81_PREVIOUS.controller.sha256}`;
const v82LineageIdentity = `hpreview-after-v82-local-${V82_PREVIOUS.controller.sha256}`;
const v83LineageIdentity = `hpreview-after-v83-local-${V83_PREVIOUS.controller.sha256}`;
const v84LineageIdentity = `hpreview-after-v84-local-${V84_PREVIOUS.controller.sha256}`;
const v85LineageIdentity = `hpreview-after-v85-local-${V85_PREVIOUS.controller.sha256}`;
const v86LineageIdentity = `hpreview-after-v86-local-${V86_PREVIOUS.controller.sha256}`;
const v87LineageIdentity = `hpreview-after-v87-local-${V87_PREVIOUS.controller.sha256}`;
const v88LineageIdentity = `hpreview-after-v88-local-${V88_PREVIOUS.controller.sha256}`;
const v89LineageIdentity = `hpreview-after-v89-local-${V89_PREVIOUS.controller.sha256}`;
const v94LineageIdentity = `hpreview-after-v94-local-${V94_PREVIOUS.controller.sha256}`;
const v95LineageIdentity = `hpreview-after-v95-local-${V95_PREVIOUS.controller.sha256}`;
const v96LineageIdentity = `hpreview-after-v96-local-${V96_PREVIOUS.controller.sha256}`;
const v97LineageIdentity = `hpreview-after-v97-local-${V97_PREVIOUS.controller.sha256}`;
const v98LineageIdentity = `hpreview-after-v98-local-${V98_PREVIOUS.controller.sha256}`;
const v99LineageIdentity = `hpreview-after-v99-local-${V99_PREVIOUS.controller.sha256}`;
const v100LineageIdentity = `hpreview-after-v100-local-${V100_PREVIOUS.controller.sha256}`;
const v101LineageIdentity = `hpreview-after-v101-local-${V101_PREVIOUS.controller.sha256}`;
const v102LineageIdentity = `hpreview-after-v102-local-${V102_PREVIOUS.controller.sha256}`;
const v103LineageIdentity = `hpreview-after-v103-local-${V103_PREVIOUS.controller.sha256}`;
const v104LineageIdentity = `hpreview-after-v104-local-${V104_PREVIOUS.controller.sha256}`;
const v105LineageIdentity = `hpreview-after-v105-local-${V105_CLOSEOUT.sha256}`;
const v106LineageIdentity = `hpreview-after-v106-local-${V106_CLOSEOUT.sha256}`;
const v93LineageIdentity = `hpreview-after-v93-local-${V93_PREVIOUS.controller.sha256}`;
const v92LineageIdentity = `hpreview-after-v92-local-${V92_PREVIOUS.controller.sha256}`;
const v91LineageIdentity = `hpreview-after-v91-local-${V91_PREVIOUS.controller.sha256}`;
const v90LineageIdentity = `hpreview-after-v90-local-${V90_PREVIOUS.controller.sha256}`;
const lineageIdentity = (postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108) => postV108 ? `hpreview-after-v108-local-${V108_CLOSEOUT.sha256}` : postV107 ? `hpreview-after-v107-local-${V107_CLOSEOUT.sha256}` : postV106 ? v106LineageIdentity : postV105 ? v105LineageIdentity : postV104 ? v104LineageIdentity : postV103 ? v103LineageIdentity : postV102 ? v102LineageIdentity : postV101 ? v101LineageIdentity : postV100 ? v100LineageIdentity : postV99 ? v99LineageIdentity : postV98 ? v98LineageIdentity : postV97 ? v97LineageIdentity : postV96 ? v96LineageIdentity : postV95 ? v95LineageIdentity : postV94 ? v94LineageIdentity : postV93 ? v93LineageIdentity : postV92 ? v92LineageIdentity : postV91 ? v91LineageIdentity : postV90 ? v90LineageIdentity
  : postV89 ? v89LineageIdentity
  : postV88 ? v88LineageIdentity
  : postV87 ? v87LineageIdentity
  : postV86 ? v86LineageIdentity
  : postV85 ? v85LineageIdentity
  : postV84 ? v84LineageIdentity
  : postV83 ? v83LineageIdentity
  : postV82 ? v82LineageIdentity : postV81 ? v81LineageIdentity : v80LineageIdentity;
export function claimV80LocalLineage({ store, storeIdentity, intent, postV81 = false, postV82 = false, postV83 = false, postV84 = false, postV85 = false, postV86 = false, postV87 = false, postV88 = false, postV89 = false, postV90 = false, postV91 = false, postV92 = false, postV93 = false, postV94 = false, postV95 = false, postV96 = false, postV97 = false, postV98 = false, postV99 = false, postV100 = false, postV101 = false, postV102 = false, postV103 = false, postV104 = false, postV105 = false, postV106 = false, postV107 = false, postV108 = false }) {
  const identity = lineageIdentity(postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108);
  return intent?.effect === "localQualification" && claimPreviewAttempt({ store, storeIdentity,
    runId: identity, authorizationId: identity,
    planSha256: intent.planSha256, deleteByUtc: intent.deleteByUtc });
}

export function v80LocalLineageMatches({ store = previewAttemptStorePath(), storeIdentity, planSha256, deleteByUtc, postV81 = false, postV82 = false, postV83 = false, postV84 = false, postV85 = false, postV86 = false, postV87 = false, postV88 = false, postV89 = false, postV90 = false, postV91 = false, postV92 = false, postV93 = false, postV94 = false, postV95 = false, postV96 = false, postV97 = false, postV98 = false, postV99 = false, postV100 = false, postV101 = false, postV102 = false, postV103 = false, postV104 = false, postV105 = false, postV106 = false, postV107 = false, postV108 = false }) {
  const id = hash(lineageIdentity(postV81, postV82, postV83, postV84, postV85, postV86, postV87, postV88, postV89, postV90, postV91, postV92, postV93, postV94, postV95, postV96, postV97, postV98, postV99, postV100, postV101, postV102, postV103, postV104, postV105, postV106, postV107, postV108));
  let directory, record;
  try {
    if (!sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity)) return false;
    directory = fs.openSync(store, fs.constants.O_RDONLY | fs.constants.O_DIRECTORY | fs.constants.O_NOFOLLOW);
    if (!sameDirectoryIdentity(fs.fstatSync(directory), storeIdentity)) return false;
    record = fs.openSync(`/proc/self/fd/${directory}/${id}.attempt`,
      fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
    const actual = fs.fstatSync(record);
    return actual.isFile() && actual.uid === storeIdentity.uid && actual.nlink === 1
      && (actual.mode & 0o777) === 0o600 && actual.size <= 2048
      && equal(parseStrictJson(fs.readFileSync(record)), {
        schemaVersion: "navia-preview-attempt/v1", runSha256: id, authorizationSha256: id, planSha256, deleteByUtc,
      }) && sameDirectoryIdentity(privateDirectoryIdentity(store), storeIdentity);
  } catch { return false; }
  finally {
    if (record !== undefined) fs.closeSync(record);
    if (directory !== undefined) fs.closeSync(directory);
  }
}

export function v79SuccessorControlMatches(current, expected, postV80 = false, postV81 = false, postV82 = false, postV83 = false, postV84 = false, postV85 = false, postV86 = false, postV87 = false, postV88 = false, postV89 = false, postV90 = false, postV91 = false, postV92 = false, postV93 = false, postV94 = false, postV95 = false, postV96 = false, postV97 = false, postV98 = false, postV99 = false, postV100 = false, postV101 = false, postV102 = false, postV103 = false, postV104 = false, postV105 = false, postV106 = false, postV107 = false, postV108 = false) {
  return equal(current.v79DualPreviewCloseout, expected.v79DualPreviewCloseout)
    && (!postV80 || equal(current.v80DualPreviewCloseout, expected.v80DualPreviewCloseout))
    && (!postV81 || equal(current.v81DualPreviewCloseout, expected.v81DualPreviewCloseout))
    && (!postV82 || (equal(current.v82LocalOnlyPreviewCloseout, expected.v82LocalOnlyPreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV83 || (equal(current.v83PreviewCloseout, expected.v83PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV84 || (equal(current.v84PreviewCloseout, expected.v84PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV85 || (equal(current.v85PreviewCloseout, expected.v85PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV86 || (equal(current.v86PreviewCloseout, expected.v86PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV87 || (equal(current.v87PreviewCloseout, expected.v87PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV88 || (equal(current.v88PreviewCloseout, expected.v88PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV89 || (equal(current.v89PreviewCloseout, expected.v89PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV90 || (equal(current.v90PreviewCloseout, expected.v90PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV91 || (equal(current.v91PreviewCloseout, expected.v91PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV92 || (equal(current.v92PreviewCloseout, expected.v92PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV93 || (equal(current.v93PreviewCloseout, expected.v93PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV94 || (equal(current.v94PreviewCloseout, expected.v94PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV95 || (equal(current.v95PreviewCloseout, expected.v95PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV96 || (equal(current.v96PreviewCloseout, V96_PREVIOUS.closeout)
      && equal(current.v96PreviewCloseout, expected.v96PreviewCloseout)
      && equal(current.hpreviewStandingUserDirection, expected.hpreviewStandingUserDirection)))
    && (!postV99 || (equal(current.v99PreviewCloseout, V99_PREVIOUS.closeout)
      && equal(current.v99PreviewCloseout, expected.v99PreviewCloseout)
      && reference(expected.v99StrictQualification)
      && equal(current.v99StrictQualification, expected.v99StrictQualification)))
    && (!postV100 || (equal(current.v100PreviewCloseout, V100_PREVIOUS.closeout)
      && equal(current.v100PreviewCloseout, expected.v100PreviewCloseout)
      && reference(expected.v99StrictQualification)
      && equal(current.v99StrictQualification, expected.v99StrictQualification)
      && reference(expected.v100SnapshotPinProof) && expected.v100SnapshotPinProof.path === V100_SNAPSHOT_PIN_PROOF_PATH
      && equal(current.v100SnapshotPinProof, expected.v100SnapshotPinProof)))
    && (!postV101 || (equal(current.postV101ConditionalApproval, V101_SCOPE)
      && equal(current.postV101OfflineResult, V101_OFFLINE_RESULT)
      && equal(current.v101PreviewCloseout, V101_PREVIOUS.closeout)
      && reference(expected.v99StrictQualification)
      && reference(expected.v101SnapshotPinProof) && expected.v101SnapshotPinProof.path === V101_SNAPSHOT_PIN_PROOF_PATH
      && V101_CONTROL_KEYS.every(key => equal(current[key], expected[key]))))
    && (!postV102 || v102ControlMatches(current, expected))
    && (!postV103 || v103ControlMatches(current, expected))
    && (!postV104 || v104ControlMatches(current, expected))
    && (!postV105 || v105ControlMatches(current, expected))
    && (!postV106 || v106ControlMatches(current, expected))
    && (!postV107 || v107ControlMatches(current, expected))
    && (!postV108 || v108ControlMatches(current, expected))
    && (!postV98 || (equal(current.v98PreviewCloseout, V98_PREVIOUS.closeout)
      && equal(current.v98PreviewCloseout, expected.v98PreviewCloseout)))
    && (!postV97 || (equal(current.v97PreviewCloseout, V97_PREVIOUS.closeout)
      && equal(current.v97PreviewCloseout, expected.v97PreviewCloseout)))
    && equal(current.v79MappingMaterial, V79_MAPPING_MATERIAL)
    && equal(expected.v79MappingMaterial, V79_MAPPING_MATERIAL);
}
