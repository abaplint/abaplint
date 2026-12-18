import {MemoryFile, Registry} from "../../../src";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {IFile} from "../../../src/files/_ifile";

const srvbXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SRVB" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <SRVB>
    <METADATA>
     <NAME>ZUI_TICKET_O4</NAME>
     <TYPE>SRVB/SVB</TYPE>
     <DESCRIPTION>Ticket</DESCRIPTION>
    </METADATA>
    <CONTENT>
     <BIND_TYPE_IMPL>
      <NAME>ZUI_TICKET_O4</NAME>
     </BIND_TYPE_IMPL>
     <BIND_TYPE>ODATA</BIND_TYPE>
     <BIND_TYPE_VERSION>V4</BIND_TYPE_VERSION>
     <SERVICES>
      <item>
       <SERVICE_NAME>ZUI_TICKET_O4</SERVICE_NAME>
       <SERVICE_CONTENT>
        <item>
         <SERVICE_VERSION>0001</SERVICE_VERSION>
         <SRVD_REF>
          <URI>/sap/bc/adt/ddic/srvd/sources/zui_ticket</URI>
          <TYPE>SRVD/SRV</TYPE>
          <NAME>ZUI_TICKET</NAME>
         </SRVD_REF>
        </item>
       </SERVICE_CONTENT>
      </item>
     </SERVICES>
    </CONTENT>
   </SRVB>
  </asx:values>
 </asx:abap>
</abapGit>`;

const g4baXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_G4BA" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <_-IWBEP_-I_V4_MSGA>
    <_-IWBEP_-I_V4_MSGA>
     <GROUP_ID>ZUI_TICKET_O4</GROUP_ID>
     <SERVICE_ID>/IWBEP/COMMON</SERVICE_ID>
     <REPOSITORY_ID>DEFAULT</REPOSITORY_ID>
     <GWBEP_VERSION>031</GWBEP_VERSION>
    </_-IWBEP_-I_V4_MSGA>
   </_-IWBEP_-I_V4_MSGA>
   <_-IWBEP_-I_V4_MSGR>
    <_-IWBEP_-I_V4_MSGR>
     <GROUP_ID>ZUI_TICKET_O4</GROUP_ID>
     <GWBEP_VERSION>031</GWBEP_VERSION>
     <ASSIGNMENT_REPO_ID>SADL</ASSIGNMENT_REPO_ID>
     <EXTERNAL_GROUP_ID>ZUI_TICKET_O4</EXTERNAL_GROUP_ID>
    </_-IWBEP_-I_V4_MSGR>
   </_-IWBEP_-I_V4_MSGR>
  </asx:values>
 </asx:abap>
</abapGit>`;

function rename(files: IFile[]): Map<string, string> {
  const reg = new Registry().addFiles([
    new MemoryFile("zui_ticket_o4.srvb.xml", srvbXML),
    ...files,
  ]).parse();
  new Renamer(reg).rename("SRVB", "zui_ticket_o4", "zui_case_o4");
  const result = new Map<string, string>();
  for (const f of reg.getFiles()) {
    result.set(f.getFilename(), f.getRaw());
  }
  return result;
}

describe("Rename SRVB", () => {

  it("the file, the names of the binding and of the service, the service definition stays", () => {
    const result = rename([]);
    expect(Array.from(result.keys())).to.deep.equal(["zui_case_o4.srvb.xml"]);
    const xml = result.get("zui_case_o4.srvb.xml")!;
    expect(xml).to.include(`<METADATA>
     <NAME>ZUI_CASE_O4</NAME>`);
    expect(xml).to.include(`<BIND_TYPE_IMPL>
      <NAME>ZUI_CASE_O4</NAME>`);
    expect(xml).to.include("<SERVICE_NAME>ZUI_CASE_O4</SERVICE_NAME>");
    expect(xml).to.include("<URI>/sap/bc/adt/ddic/srvd/sources/zui_ticket</URI>");
    expect(xml).to.include("<NAME>ZUI_TICKET</NAME>");
    expect(xml).to.not.include("ZUI_TICKET_O4");
  });

  it("the service group of the same name, its file and its ids", () => {
    const result = rename([new MemoryFile("zui_ticket_o4.g4ba.xml", g4baXML)]);
    expect(Array.from(result.keys()).sort()).to.deep.equal(["zui_case_o4.g4ba.xml", "zui_case_o4.srvb.xml"]);
    const xml = result.get("zui_case_o4.g4ba.xml")!;
    expect(xml).to.include("<GROUP_ID>ZUI_CASE_O4</GROUP_ID>");
    expect(xml).to.include("<EXTERNAL_GROUP_ID>ZUI_CASE_O4</EXTERNAL_GROUP_ID>");
    expect(xml).to.not.include("ZUI_TICKET_O4");
    expect(xml).to.include("<SERVICE_ID>/IWBEP/COMMON</SERVICE_ID>");
  });

  it("a service group of another name is not changed", () => {
    const other = g4baXML.replace(/ZUI_TICKET_O4/g, "ZUI_OTHER_O4");
    const result = rename([new MemoryFile("zui_other_o4.g4ba.xml", other)]);
    expect(result.get("zui_other_o4.g4ba.xml")).to.equal(other);
  });

});
