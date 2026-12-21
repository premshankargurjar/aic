const solc=require('solc'),fs=require('fs');
const [,,file,opt,evm,out]=process.argv;
const input={language:'Solidity',sources:{[require('path').basename(file)]:{content:fs.readFileSync(file,'utf8')}},
settings:{optimizer:{enabled:opt==='1',runs:200},outputSelection:{'*':{'*':['abi','evm.bytecode.object','evm.deployedBytecode.object','evm.deployedBytecode.immutableReferences','metadata'],'':['ast']}}}};
if(evm&&evm!=='default') input.settings.evmVersion=evm;
const r=JSON.parse(solc.compile(JSON.stringify(input)));
(r.errors||[]).forEach(e=>console.error(e.severity, e.formattedMessage));
fs.writeFileSync(out,JSON.stringify(r));
