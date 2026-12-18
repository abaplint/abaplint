import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IFile} from "../../../src/files/_ifile";

function clas(name: string): IFile[] {
  return [
    new MemoryFile(name + ".clas.abap", `CLASS ${name} DEFINITION PUBLIC CREATE PUBLIC.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`),
    new MemoryFile(name + ".clas.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>${name.toUpperCase()}</CLSNAME>
    <LANGU>E</LANGU>
    <STATE>1</STATE>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`),
  ];
}

function artifact(name: string, type: string, art: string): string {
  return `    <_-IWBEP_-I_SBD_GA>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <NODE_UUID>AkKwlJeRHt6lifv/R9mb7g==</NODE_UUID>
     <NAME>${name}</NAME>
     <PGMID>R3TR</PGMID>
     <TROBJ_TYPE>${type}</TROBJ_TYPE>
     <TROBJ_NAME>${name}</TROBJ_NAME>
     <GEN_ART_TYPE>${art}</GEN_ART_TYPE>
    </_-IWBEP_-I_SBD_GA>
`;
}

const iwpr = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_IWPR" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <_-IWBEP_-I_SBD_GA>
${artifact("ZCL_DEMO_MPC", "CLAS", "MPCB")}${artifact("ZCL_DEMO_MPC_EXT", "CLAS", "MPCS")}${artifact("ZCL_DEMO_DPC", "CLAS", "DPCB")}${artifact("ZCL_DEMO_DPC_EXT", "CLAS", "DPCS")}${artifact("ZDEMO_MDL", "IWMO", "MDL")}${artifact("ZDEMO_SRV", "IWSV", "SRV")}   </_-IWBEP_-I_SBD_GA>
   <_-IWBEP_-I_SBD_MD>
    <_-IWBEP_-I_SBD_MD>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <TECHNICAL_NAME>ZDEMO_MDL</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <MPC>ZCL_DEMO_MPC_EXT</MPC>
    </_-IWBEP_-I_SBD_MD>
   </_-IWBEP_-I_SBD_MD>
   <_-IWBEP_-I_SBD_SV>
    <_-IWBEP_-I_SBD_SV>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <TECHNICAL_NAME>ZDEMO_SRV</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <DPC>ZCL_DEMO_DPC_EXT</DPC>
     <EXTERNAL_NAME>ZDEMO_SRV</EXTERNAL_NAME>
    </_-IWBEP_-I_SBD_SV>
   </_-IWBEP_-I_SBD_SV>
  </asx:values>
 </asx:abap>
</abapGit>`;

const iwmo = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_IWMO" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <_-IWBEP_-I_MGW_OHD>
    <_-IWBEP_-I_MGW_OHD>
     <TECHNICAL_NAME>ZDEMO_MDL</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <CLASS_NAME>ZCL_DEMO_MPC_EXT</CLASS_NAME>
    </_-IWBEP_-I_MGW_OHD>
   </_-IWBEP_-I_MGW_OHD>
  </asx:values>
 </asx:abap>
</abapGit>`;

const iwsv = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_IWSV" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <_-IWBEP_-I_MGW_SRH>
    <_-IWBEP_-I_MGW_SRH>
     <TECHNICAL_NAME>ZDEMO_SRV</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <EXTERNAL_NAME>ZDEMO_SRV</EXTERNAL_NAME>
     <CLASS_NAME>ZCL_DEMO_DPC_EXT</CLASS_NAME>
    </_-IWBEP_-I_MGW_SRH>
   </_-IWBEP_-I_MGW_SRH>
  </asx:values>
 </asx:abap>
</abapGit>`;

// file names as abapGit writes them, the version after the name padded with spaces
const iwprFile = "zdemo_project.iwpr.xml";
const iwmoFile = "zdemo_mdl                       0001.iwmo.xml";
const iwsvFile = "zdemo_srv                          0001.iwsv.xml";

function rename(oldName: string, newName: string, extra: IFile[] = []): Map<string, string> {
  const reg = new Registry().addFiles([
    ...clas("zcl_demo_mpc_ext"),
    ...clas("zcl_demo_dpc_ext"),
    new MemoryFile(iwprFile, iwpr),
    new MemoryFile(iwmoFile, iwmo),
    new MemoryFile(iwsvFile, iwsv),
    ...extra,
  ]).parse();
  new Renamer(reg).rename("CLAS", oldName, newName);
  const result = new Map<string, string>();
  for (const f of reg.getFiles()) {
    result.set(f.getFilename(), f.getRaw());
  }
  return result;
}

describe("Rename CLAS, the Gateway objects follow", () => {

  it("the data provider class, in the project and in the service", () => {
    const result = rename("zcl_demo_dpc_ext", "zcl_case_dpc_ext");
    const project = result.get(iwprFile)!;
    expect(project).to.include("<DPC>ZCL_CASE_DPC_EXT</DPC>");
    expect(project).to.include(`<NAME>ZCL_CASE_DPC_EXT</NAME>
     <PGMID>R3TR</PGMID>
     <TROBJ_TYPE>CLAS</TROBJ_TYPE>
     <TROBJ_NAME>ZCL_CASE_DPC_EXT</TROBJ_NAME>`);
    expect(project).to.not.include("ZCL_DEMO_DPC_EXT");
    expect(project).to.include("<MPC>ZCL_DEMO_MPC_EXT</MPC>");
    expect(project).to.include("<TROBJ_NAME>ZCL_DEMO_DPC</TROBJ_NAME>");
    expect(result.get(iwsvFile)).to.include("<CLASS_NAME>ZCL_CASE_DPC_EXT</CLASS_NAME>");
    expect(result.get(iwmoFile)).to.equal(iwmo);
  });

  it("the model provider class, in the project and in the model", () => {
    const result = rename("zcl_demo_mpc_ext", "zcl_case_mpc_ext");
    const project = result.get(iwprFile)!;
    expect(project).to.include("<MPC>ZCL_CASE_MPC_EXT</MPC>");
    expect(project).to.include("<TROBJ_NAME>ZCL_CASE_MPC_EXT</TROBJ_NAME>");
    expect(project).to.not.include("ZCL_DEMO_MPC_EXT");
    expect(result.get(iwmoFile)).to.include("<CLASS_NAME>ZCL_CASE_MPC_EXT</CLASS_NAME>");
    expect(result.get(iwsvFile)).to.equal(iwsv);
  });

  it("an artifact of another type with the name of the class stays", () => {
    const result = rename("zdemo_srv", "zcl_case_srv", clas("zdemo_srv"));
    expect(result.get(iwprFile)).to.equal(iwpr);
  });

  it("another class, nothing changes", () => {
    const result = rename("zcl_demo_other", "zcl_case_other", clas("zcl_demo_other"));
    expect(result.get(iwprFile)).to.equal(iwpr);
    expect(result.get(iwmoFile)).to.equal(iwmo);
    expect(result.get(iwsvFile)).to.equal(iwsv);
  });

});
