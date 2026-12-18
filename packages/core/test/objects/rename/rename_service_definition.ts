import {MemoryFile, Registry} from "../../../src";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {IFile} from "../../../src/files/_ifile";

const srvdXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SRVD" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <SRVD>
    <NAME>ZUI_TICKET</NAME>
    <TYPE>SRVD/SRV</TYPE>
    <DESCRIPTION>Ticket</DESCRIPTION>
    <SOURCE_URI>./zui_ticket/source/main</SOURCE_URI>
    <SOURCE_TYPE>ABAP_SOURCE</SOURCE_TYPE>
   </SRVD>
  </asx:values>
 </asx:abap>
</abapGit>`;

const srvd = `@EndUserText.label: 'Ticket'
define service ZUI_TICKET {
  expose ZI_TICKET as Ticket;
}`;

function srvbXML(name: string, service: string): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_SRVB" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <SRVB>
    <METADATA>
     <NAME>${name}</NAME>
     <TYPE>SRVB/SVB</TYPE>
     <DESCRIPTION>Ticket</DESCRIPTION>
    </METADATA>
    <CONTENT>
     <BIND_TYPE_IMPL>
      <NAME>${name}</NAME>
     </BIND_TYPE_IMPL>
     <BIND_TYPE>ODATA</BIND_TYPE>
     <BIND_TYPE_VERSION>V4</BIND_TYPE_VERSION>
     <SERVICES>
      <item>
       <SERVICE_NAME>${name}</SERVICE_NAME>
       <SERVICE_CONTENT>
        <item>
         <SERVICE_VERSION>0001</SERVICE_VERSION>
         <SRVD_REF>
          <URI>/sap/bc/adt/ddic/srvd/sources/${service.toLowerCase()}</URI>
          <TYPE>SRVD/SRV</TYPE>
          <NAME>${service}</NAME>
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
}

function rename(files: IFile[]): Map<string, string> {
  const reg = new Registry().addFiles([
    new MemoryFile("zui_ticket.srvd.xml", srvdXML),
    new MemoryFile("zui_ticket.srvd.srvdsrv", srvd),
    ...files,
  ]).parse();
  new Renamer(reg).rename("SRVD", "zui_ticket", "zui_case");
  const result = new Map<string, string>();
  for (const f of reg.getFiles()) {
    result.set(f.getFilename(), f.getRaw());
  }
  return result;
}

describe("Rename SRVD", () => {

  it("the files, the XML and the source", () => {
    const result = rename([]);
    expect(Array.from(result.keys()).sort()).to.deep.equal(["zui_case.srvd.srvdsrv", "zui_case.srvd.xml"]);
    const xml = result.get("zui_case.srvd.xml")!;
    expect(xml).to.include("<NAME>ZUI_CASE</NAME>");
    expect(xml).to.include("<SOURCE_URI>./zui_case/source/main</SOURCE_URI>");
    expect(xml.toLowerCase()).to.not.include("zui_ticket");
    expect(result.get("zui_case.srvd.srvdsrv")).to.equal(`@EndUserText.label: 'Ticket'
define service ZUI_CASE {
  expose ZI_TICKET as Ticket;
}`);
  });

  it("the reference of a service binding, its name stays", () => {
    const result = rename([new MemoryFile("zui_ticket_o4.srvb.xml", srvbXML("ZUI_TICKET_O4", "ZUI_TICKET"))]);
    const xml = result.get("zui_ticket_o4.srvb.xml")!;
    expect(xml).to.include("<URI>/sap/bc/adt/ddic/srvd/sources/zui_case</URI>");
    expect(xml).to.include("<NAME>ZUI_CASE</NAME>");
    expect(xml).to.include("<NAME>ZUI_TICKET_O4</NAME>");
    expect(xml).to.include("<SERVICE_NAME>ZUI_TICKET_O4</SERVICE_NAME>");
  });

  it("a binding of the same name as the service, only the reference changes", () => {
    const result = rename([new MemoryFile("zui_ticket.srvb.xml", srvbXML("ZUI_TICKET", "ZUI_TICKET"))]);
    const xml = result.get("zui_ticket.srvb.xml")!;
    expect(xml).to.include(`<METADATA>
     <NAME>ZUI_TICKET</NAME>`);
    expect(xml).to.include("<SERVICE_NAME>ZUI_TICKET</SERVICE_NAME>");
    expect(xml).to.include(`<URI>/sap/bc/adt/ddic/srvd/sources/zui_case</URI>
          <TYPE>SRVD/SRV</TYPE>
          <NAME>ZUI_CASE</NAME>`);
  });

  it("a binding of another service is not changed", () => {
    const other = srvbXML("ZUI_OTHER_O4", "ZUI_TICKET_TEXT");
    const result = rename([new MemoryFile("zui_other_o4.srvb.xml", other)]);
    expect(result.get("zui_other_o4.srvb.xml")).to.equal(other);
  });

});
