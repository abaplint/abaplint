import {MemoryFile, Registry} from "../../../src";
import {expect} from "chai";
import {Renamer} from "../../../src/objects/rename/renamer";
import {IFile} from "../../../src/files/_ifile";

const xml = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DDLS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DDLS>
    <DDLNAME>ZI_TICKET</DDLNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <DDTEXT>Ticket</DDTEXT>
    <SOURCE_TYPE>W</SOURCE_TYPE>
   </DDLS>
  </asx:values>
 </asx:abap>
</abapGit>`;

const ddls = `@EndUserText.label: 'Ticket'
define view entity ZI_TICKET
  as select from ztticket
{
  key id,
      title
}`;

function rename(files: IFile[]): Map<string, string> {
  const reg = new Registry().addFiles([
    new MemoryFile("zi_ticket.ddls.xml", xml),
    new MemoryFile("zi_ticket.ddls.asddls", ddls),
    ...files,
  ]).parse();
  reg.findIssues(); // builds the ddic references
  new Renamer(reg).rename("DDLS", "zi_ticket", "zi_case");
  const result = new Map<string, string>();
  for (const f of reg.getFiles()) {
    result.set(f.getFilename(), f.getRaw());
  }
  return result;
}

describe("Rename DDLS", () => {

  it("no references, the files, the XML and the entity name", () => {
    const result = rename([]);
    expect(Array.from(result.keys()).sort()).to.deep.equal(["zi_case.ddls.asddls", "zi_case.ddls.xml"]);
    expect(result.get("zi_case.ddls.xml")).to.include("<DDLNAME>ZI_CASE</DDLNAME>");
    expect(result.get("zi_case.ddls.asddls")).to.include("define view entity ZI_CASE\n");
  });

  it("ABAP, SELECT FROM and TYPE", () => {
    const prog = `REPORT zprog_ddls.
DATA rows TYPE STANDARD TABLE OF zi_ticket WITH EMPTY KEY.
SELECT * FROM zi_ticket INTO TABLE @rows.
SELECT SINGLE title FROM ZI_TICKET WHERE id = 1 INTO @DATA(title).`;
    const result = rename([new MemoryFile("zprog_ddls.prog.abap", prog)]);
    expect(result.get("zprog_ddls.prog.abap")).to.equal(`REPORT zprog_ddls.
DATA rows TYPE STANDARD TABLE OF zi_case WITH EMPTY KEY.
SELECT * FROM zi_case INTO TABLE @rows.
SELECT SINGLE title FROM zi_case WHERE id = 1 INTO @DATA(title).`);
  });

  it("another view, select from and association, a longer name stays", () => {
    const other = `define view entity ZC_TICKET
  as select from ZI_TICKET as t
  association [0..1] to zi_ticket as _self on _self.id = t.id
  association [0..*] to ZI_TICKET_TEXT as _text on _text.id = t.id
{
  key t.id,
      _self,
      _text
}`;
    const result = rename([new MemoryFile("zc_ticket.ddls.asddls", other)]);
    expect(result.get("zc_ticket.ddls.asddls")).to.equal(`define view entity ZC_TICKET
  as select from ZI_CASE as t
  association [0..1] to zi_case as _self on _self.id = t.id
  association [0..*] to ZI_TICKET_TEXT as _text on _text.id = t.id
{
  key t.id,
      _self,
      _text
}`);
  });

  it("two occurrences in one line, and the entity of a value help", () => {
    const other = `define view entity ZC_PAIR as select from ZI_TICKET as a inner join ZI_TICKET as b on a.id = b.id
{
  @Consumption.valueHelpDefinition: [{ entity: { name: 'ZI_TICKET', element: 'id' } }]
  key a.id
}`;
    const result = rename([new MemoryFile("zc_pair.ddls.asddls", other)]);
    expect(result.get("zc_pair.ddls.asddls")).to.equal(`define view entity ZC_PAIR as select from ZI_CASE as a inner join ZI_CASE as b on a.id = b.id
{
  @Consumption.valueHelpDefinition: [{ entity: { name: 'ZI_CASE', element: 'id' } }]
  key a.id
}`);
  });

  it("metadata extension, access control and service definition", () => {
    const ddlx = `@Metadata.layer: #CUSTOMER
annotate entity ZI_TICKET with
{
  id;
}`;
    const dcls = `@EndUserText.label: 'Ticket'
define role ZI_TICKET_ROLE {
  grant select on ZI_TICKET where true;
}`;
    const srvd = `define service ZUI_TICKET {
  expose ZI_TICKET as Ticket;
}`;
    const result = rename([
      new MemoryFile("zi_ticket_ext.ddlx.asddlxs", ddlx),
      new MemoryFile("zi_ticket_role.dcls.asdcls", dcls),
      new MemoryFile("zui_ticket.srvd.srvdsrv", srvd),
    ]);
    expect(result.get("zi_ticket_ext.ddlx.asddlxs")).to.include("annotate entity ZI_CASE with");
    expect(result.get("zi_ticket_role.dcls.asdcls")).to.include("define role ZI_TICKET_ROLE {");
    expect(result.get("zi_ticket_role.dcls.asdcls")).to.include("grant select on ZI_CASE where true;");
    expect(result.get("zui_ticket.srvd.srvdsrv")).to.include("expose ZI_CASE as Ticket;");
  });

  it("a behavior definition of the same name, not supported", () => {
    const bdef = `managed implementation in class zbp_i_ticket unique;
define behavior for ZI_TICKET
{
  create;
}`;
    const reg = new Registry().addFiles([
      new MemoryFile("zi_ticket.ddls.xml", xml),
      new MemoryFile("zi_ticket.ddls.asddls", ddls),
      new MemoryFile("zi_ticket.bdef.asbdef", bdef),
    ]).parse();
    expect(() => new Renamer(reg).rename("DDLS", "zi_ticket", "zi_case")).to.throw("renaming BDEF is not supported");
    expect(reg.getFileByName("zi_ticket.ddls.asddls")?.getRaw()).to.equal(ddls);
  });

});
