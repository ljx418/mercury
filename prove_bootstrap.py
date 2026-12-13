import json, sys
from binding_acquisition_fixture import operator_bootstrap_state
state = operator_bootstrap_state()
print("BOOTSTRAP_STATE=" + json.dumps(state, default=str))
sys.exit(0 if state.get("state") == "verified" else 3)
