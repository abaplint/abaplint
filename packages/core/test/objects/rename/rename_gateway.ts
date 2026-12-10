import {MemoryFile} from "../../../src/files/memory_file";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {Registry} from "../../../src/registry";
import {IFile} from "../../../src/files/_ifile";

function abapGit(serializer: string, values: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
${values}  </asx:values>
 </asx:abap>
</abapGit>`;
}

function artifact(name: string, type: string): string {
  return `    <_-IWBEP_-I_SBD_GA>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <NAME>${name}</NAME>
     <PGMID>R3TR</PGMID>
     <TROBJ_TYPE>${type}</TROBJ_TYPE>
     <TROBJ_NAME>${name}</TROBJ_NAME>
    </_-IWBEP_-I_SBD_GA>
`;
}

const iwpr = abapGit("IWPR", `   <_-IWBEP_-I_SBD_GA>
${artifact("ZCL_DEMO_DPC_EXT", "CLAS")}${artifact("ZDEMO_MDL", "IWMO")}${artifact("ZDEMO_SRV", "IWSV")}   </_-IWBEP_-I_SBD_GA>
   <_-IWBEP_-I_SBD_MD>
    <_-IWBEP_-I_SBD_MD>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <TECHNICAL_NAME>ZDEMO_MDL</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <VALUE_NS>ZDEMO_SRV</VALUE_NS>
    </_-IWBEP_-I_SBD_MD>
   </_-IWBEP_-I_SBD_MD>
   <_-IWBEP_-I_SBD_PRT>
    <_-IWBEP_-I_SBD_PRT>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <DESCRIPTION>ZDEMO_PROJECT</DESCRIPTION>
    </_-IWBEP_-I_SBD_PRT>
   </_-IWBEP_-I_SBD_PRT>
   <_-IWBEP_-I_SBD_SV>
    <_-IWBEP_-I_SBD_SV>
     <PROJECT>ZDEMO_PROJECT</PROJECT>
     <TECHNICAL_NAME>ZDEMO_SRV</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <EXTERNAL_NAME>ZDEMO_SRV</EXTERNAL_NAME>
    </_-IWBEP_-I_SBD_SV>
   </_-IWBEP_-I_SBD_SV>
`);

const iwmo = abapGit("IWMO", `   <_-IWBEP_-I_MGW_OHD>
    <_-IWBEP_-I_MGW_OHD>
     <TECHNICAL_NAME>ZDEMO_MDL</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <CLASS_NAME>ZCL_DEMO_MPC_EXT</CLASS_NAME>
    </_-IWBEP_-I_MGW_OHD>
   </_-IWBEP_-I_MGW_OHD>
   <_-IWBEP_-I_MGW_OHT>
    <_-IWBEP_-I_MGW_OHT>
     <TECHNICAL_NAME>ZDEMO_MDL</TECHNICAL_NAME>
     <DESCRIPTION>ZDEMO_MDL</DESCRIPTION>
    </_-IWBEP_-I_MGW_OHT>
   </_-IWBEP_-I_MGW_OHT>
`);

const iwsv = abapGit("IWSV", `   <_-IWBEP_-I_MGW_SRG>
    <_-IWBEP_-I_MGW_SRG>
     <GROUP_TECH_NAME>ZDEMO_SRV</GROUP_TECH_NAME>
     <GROUP_VERSION>0001</GROUP_VERSION>
     <MODEL_TECH_NAME>ZDEMO_MDL</MODEL_TECH_NAME>
     <MODEL_VERSION>0001</MODEL_VERSION>
    </_-IWBEP_-I_MGW_SRG>
   </_-IWBEP_-I_MGW_SRG>
   <_-IWBEP_-I_MGW_SRH>
    <_-IWBEP_-I_MGW_SRH>
     <TECHNICAL_NAME>ZDEMO_SRV</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <EXTERNAL_NAME>ZDEMO_SRV</EXTERNAL_NAME>
     <CLASS_NAME>ZCL_DEMO_DPC_EXT</CLASS_NAME>
    </_-IWBEP_-I_MGW_SRH>
   </_-IWBEP_-I_MGW_SRH>
`);

const iwom = abapGit("IWOM", `   <_-IWFND_-I_MED_EMM>
    <_-IWFND_-I_MED_EMM>
     <MODEL_IDENTIFIER>ZDEMO_MDL_0001_BE</MODEL_IDENTIFIER>
     <EXTERNAL_NAME>ZDEMO_SRV</EXTERNAL_NAME>
     <EXT_MODEL_TNAME>ZDEMO_MDL_0001</EXT_MODEL_TNAME>
    </_-IWFND_-I_MED_EMM>
   </_-IWFND_-I_MED_EMM>
   <_-IWFND_-I_MED_OHD>
    <_-IWFND_-I_MED_OHD>
     <MODEL_IDENTIFIER>ZDEMO_MDL_0001_BE</MODEL_IDENTIFIER>
     <MODEL_NAME>ZDEMO_MDL</MODEL_NAME>
     <VERSION>0001</VERSION>
    </_-IWFND_-I_MED_OHD>
   </_-IWFND_-I_MED_OHD>
`);

const iwsg = abapGit("IWSG", `   <_-IWFND_-I_MED_SIN>
    <_-IWFND_-I_MED_SIN>
     <SRV_IDENTIFIER>ZDEMO_SRV_0001</SRV_IDENTIFIER>
     <NAME>BEP_SVC_SERVICE_IDENT</NAME>
     <VALUE>ZDEMO_SRV_0001</VALUE>
    </_-IWFND_-I_MED_SIN>
    <_-IWFND_-I_MED_SIN>
     <SRV_IDENTIFIER>ZDEMO_SRV_0001</SRV_IDENTIFIER>
     <NAME>BEP_SVC_SERVICE_NAME</NAME>
     <VALUE>ZDEMO_SRV</VALUE>
    </_-IWFND_-I_MED_SIN>
   </_-IWFND_-I_MED_SIN>
   <_-IWFND_-I_MED_SRG>
    <_-IWFND_-I_MED_SRG>
     <SRV_IDENTIFIER>ZDEMO_SRV_0001</SRV_IDENTIFIER>
     <MODEL_IDENTIFIER>ZDEMO_MDL_0001_BE</MODEL_IDENTIFIER>
    </_-IWFND_-I_MED_SRG>
   </_-IWFND_-I_MED_SRG>
   <_-IWFND_-I_MED_SRH>
    <_-IWFND_-I_MED_SRH>
     <SRV_IDENTIFIER>ZDEMO_SRV_0001</SRV_IDENTIFIER>
     <OBJECT_NAME>ZDEMO_SRV</OBJECT_NAME>
     <SERVICE_NAME>ZDEMO_SRV</SERVICE_NAME>
     <SERVICE_VERSION>0001</SERVICE_VERSION>
    </_-IWFND_-I_MED_SRH>
   </_-IWFND_-I_MED_SRH>
   <_-IWFND_-I_MED_SRT>
    <_-IWFND_-I_MED_SRT>
     <SRV_IDENTIFIER>ZDEMO_SRV_0001</SRV_IDENTIFIER>
     <DESCRIPTION>ZDEMO_SRV</DESCRIPTION>
    </_-IWFND_-I_MED_SRT>
   </_-IWFND_-I_MED_SRT>
`);

const g4ba = abapGit("G4BA", `   <_-IWBEP_-I_V4_MSGA>
    <_-IWBEP_-I_V4_MSGA>
     <GROUP_ID>ZDEMO_GROUP_O4</GROUP_ID>
     <SERVICE_ID>/IWBEP/COMMON</SERVICE_ID>
    </_-IWBEP_-I_V4_MSGA>
   </_-IWBEP_-I_V4_MSGA>
   <_-IWBEP_-I_V4_MSGR>
    <_-IWBEP_-I_V4_MSGR>
     <GROUP_ID>ZDEMO_GROUP_O4</GROUP_ID>
     <EXTERNAL_GROUP_ID>ZDEMO_GROUP_O4</EXTERNAL_GROUP_ID>
    </_-IWBEP_-I_V4_MSGR>
   </_-IWBEP_-I_V4_MSGR>
`);

// as abapGit writes them: the technical name padded with blanks, then the version
const iwsvFile = "zdemo_srv" + " ".repeat(26) + "0001.iwsv.xml";
const iwmoFile = "zdemo_mdl" + " ".repeat(23) + "0001.iwmo.xml";
const iwsvName = "ZDEMO_SRV" + " ".repeat(26) + "0001";
const iwmoName = "ZDEMO_MDL" + " ".repeat(23) + "0001";

function rename(type: string, oldName: string, newName: string, extra: IFile[] = []): Map<string, string> {
  const reg = new Registry().addFiles([
    new MemoryFile("zdemo_project.iwpr.xml", iwpr),
    new MemoryFile(iwmoFile, iwmo),
    new MemoryFile(iwsvFile, iwsv),
    new MemoryFile("zdemo_mdl_0001_be.iwom.xml", iwom),
    new MemoryFile("zdemo_srv_0001.iwsg.xml", iwsg),
    ...extra,
  ]).parse();
  new Renamer(reg).rename(type, oldName, newName);
  const result = new Map<string, string>();
  for (const f of reg.getFiles()) {
    result.set(f.getFilename(), f.getRaw());
  }
  return result;
}

describe("Rename Gateway objects", () => {

  it("IWSV, the service, its registration, the model registration and the project", () => {
    const result = rename("IWSV", iwsvName, "ZCASE_SRV");
    const newFile = "zcase_srv" + " ".repeat(26) + "0001.iwsv.xml";
    expect(Array.from(result.keys()).sort()).to.deep.equal(
      [iwmoFile, newFile, "zcase_srv_0001.iwsg.xml", "zdemo_mdl_0001_be.iwom.xml", "zdemo_project.iwpr.xml"].sort());

    const service = result.get(newFile)!;
    expect(service).to.include("<GROUP_TECH_NAME>ZCASE_SRV</GROUP_TECH_NAME>");
    expect(service).to.include("<TECHNICAL_NAME>ZCASE_SRV</TECHNICAL_NAME>");
    expect(service).to.include("<EXTERNAL_NAME>ZCASE_SRV</EXTERNAL_NAME>");
    expect(service).to.include("<MODEL_TECH_NAME>ZDEMO_MDL</MODEL_TECH_NAME>");

    const registration = result.get("zcase_srv_0001.iwsg.xml")!;
    expect(registration).to.include("<SRV_IDENTIFIER>ZCASE_SRV_0001</SRV_IDENTIFIER>");
    expect(registration).to.include("<VALUE>ZCASE_SRV_0001</VALUE>");
    expect(registration).to.include("<VALUE>ZCASE_SRV</VALUE>");
    expect(registration).to.include("<OBJECT_NAME>ZCASE_SRV</OBJECT_NAME>");
    expect(registration).to.include("<SERVICE_NAME>ZCASE_SRV</SERVICE_NAME>");
    expect(registration).to.include("<MODEL_IDENTIFIER>ZDEMO_MDL_0001_BE</MODEL_IDENTIFIER>");
    expect(registration).to.include("<DESCRIPTION>ZDEMO_SRV</DESCRIPTION>");

    expect(result.get("zdemo_mdl_0001_be.iwom.xml")).to.include("<EXTERNAL_NAME>ZCASE_SRV</EXTERNAL_NAME>");

    const project = result.get("zdemo_project.iwpr.xml")!;
    expect(project).to.include(`<TECHNICAL_NAME>ZCASE_SRV</TECHNICAL_NAME>
     <VERSION>0001</VERSION>
     <EXTERNAL_NAME>ZCASE_SRV</EXTERNAL_NAME>`);
    expect(project).to.include("<VALUE_NS>ZCASE_SRV</VALUE_NS>");
    expect(project).to.include(artifact("ZCASE_SRV", "IWSV").replace("ZDEMO_PROJECT", "ZDEMO_PROJECT"));
    expect(project).to.include("<TECHNICAL_NAME>ZDEMO_MDL</TECHNICAL_NAME>");
    expect(project).to.not.include("ZDEMO_SRV");
    expect(result.get(iwmoFile)).to.equal(iwmo);
  });

  it("IWSV, the new name given with blanks and the version keeps the column", () => {
    const result = rename("IWSV", iwsvName, "ZCASE_SERVICE   0001");
    const newFile = "zcase_service" + " ".repeat(22) + "0001.iwsv.xml";
    expect(result.has(newFile)).to.equal(true);
    expect(result.get(newFile)).to.include("<TECHNICAL_NAME>ZCASE_SERVICE</TECHNICAL_NAME>");
    expect(result.has("zcase_service_0001.iwsg.xml")).to.equal(true);
  });

  it("IWMO, the model, its registration, the service, the service registration and the project", () => {
    const result = rename("IWMO", iwmoName, "ZCASE_MDL");
    const newFile = "zcase_mdl" + " ".repeat(23) + "0001.iwmo.xml";
    expect(Array.from(result.keys()).sort()).to.deep.equal(
      [newFile, iwsvFile, "zcase_mdl_0001_be.iwom.xml", "zdemo_srv_0001.iwsg.xml", "zdemo_project.iwpr.xml"].sort());

    const model = result.get(newFile)!;
    expect(model).to.include("<TECHNICAL_NAME>ZCASE_MDL</TECHNICAL_NAME>");
    expect(model).to.include("<DESCRIPTION>ZDEMO_MDL</DESCRIPTION>");
    expect(model).to.include("<CLASS_NAME>ZCL_DEMO_MPC_EXT</CLASS_NAME>");

    const registration = result.get("zcase_mdl_0001_be.iwom.xml")!;
    expect(registration).to.include("<MODEL_IDENTIFIER>ZCASE_MDL_0001_BE</MODEL_IDENTIFIER>");
    expect(registration).to.include("<EXT_MODEL_TNAME>ZCASE_MDL_0001</EXT_MODEL_TNAME>");
    expect(registration).to.include("<MODEL_NAME>ZCASE_MDL</MODEL_NAME>");
    expect(registration).to.include("<EXTERNAL_NAME>ZDEMO_SRV</EXTERNAL_NAME>");

    expect(result.get(iwsvFile)).to.include("<MODEL_TECH_NAME>ZCASE_MDL</MODEL_TECH_NAME>");
    expect(result.get("zdemo_srv_0001.iwsg.xml")).to.include("<MODEL_IDENTIFIER>ZCASE_MDL_0001_BE</MODEL_IDENTIFIER>");

    const project = result.get("zdemo_project.iwpr.xml")!;
    expect(project).to.include("<TECHNICAL_NAME>ZCASE_MDL</TECHNICAL_NAME>");
    expect(project).to.include("<TROBJ_NAME>ZCASE_MDL</TROBJ_NAME>");
    expect(project).to.not.include("ZDEMO_MDL");
    expect(project).to.include("<TECHNICAL_NAME>ZDEMO_SRV</TECHNICAL_NAME>");
  });

  it("IWPR, the project, its entries and its file, the description and the generated objects stay", () => {
    const result = rename("IWPR", "zdemo_project", "zcase_project");
    expect(result.has("zcase_project.iwpr.xml")).to.equal(true);
    const project = result.get("zcase_project.iwpr.xml")!;
    expect(project.match(/<PROJECT>ZCASE_PROJECT<\/PROJECT>/g)?.length).to.equal(6);
    expect(project).to.not.include("<PROJECT>ZDEMO_PROJECT</PROJECT>");
    expect(project).to.include("<DESCRIPTION>ZDEMO_PROJECT</DESCRIPTION>");
    expect(result.get(iwsvFile)).to.equal(iwsv);
    expect(result.get(iwmoFile)).to.equal(iwmo);
  });

  it("G4BA alone, its file and its ids", () => {
    const result = rename("G4BA", "zdemo_group_o4", "zcase_group_o4", [new MemoryFile("zdemo_group_o4.g4ba.xml", g4ba)]);
    const group = result.get("zcase_group_o4.g4ba.xml")!;
    expect(group).to.include("<GROUP_ID>ZCASE_GROUP_O4</GROUP_ID>");
    expect(group).to.include("<EXTERNAL_GROUP_ID>ZCASE_GROUP_O4</EXTERNAL_GROUP_ID>");
    expect(group).to.not.include("ZDEMO_GROUP_O4");
    expect(result.get(iwsvFile)).to.equal(iwsv);
  });

});
