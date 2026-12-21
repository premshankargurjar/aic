import sys,json
from crytic_compile import CryticCompile
from crytic_compile.platform.solc_standard_json import SolcStandardJson
from slither import Slither
f=sys.argv[1]
sj=SolcStandardJson()
sj.add_source_file(f)
sj.to_dict()
cc=CryticCompile(sj, solc='solc', solc_args=None)
sl=Slither(cc)
from slither.detectors import all_detectors
import inspect
from slither.detectors.abstract_detector import AbstractDetector
for _,d in inspect.getmembers(all_detectors,inspect.isclass):
    if issubclass(d,AbstractDetector): sl.register_detector(d)
res=sl.run_detectors()
flat=[x for r in res for x in r]
from collections import Counter
print(Counter(x['impact'] for x in flat))
out=[]
for x in flat:
    print(f"[{x['impact']}/{x['check']}] {x['description'].strip().splitlines()[0]}")
    out.append({'impact':x['impact'],'check':x['check'],'confidence':x['confidence'],'description':x['description']})
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
