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

const versionsURI = "/sap/bc/adt/repository/informationsystem/abaplanguageversions?uri=";

const bdefXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_BDEF" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <BDEF>
    <NAME>ZI_TICKET</NAME>
    <TYPE>BDEF/BDO</TYPE>
    <DESCRIPTION>Ticket</DESCRIPTION>
    <LINKS>
     <item>
      <HREF>./zi_ticket/source/main/versions</HREF>
      <REL>http://www.sap.com/adt/relations/versions</REL>
     </item>
     <item>
      <HREF>${versionsURI}%2Fsap%2Fbc%2Fadt%2Fbo%2Fbehaviordefinitions%2Fzi_ticket</HREF>
      <REL>http://www.sap.com/adt/relations/informationsystem/abaplanguageversions</REL>
     </item>
    </LINKS>
    <SOURCE_URI>./zi_ticket/source/main</SOURCE_URI>
   </BDEF>
  </asx:values>
 </asx:abap>
</abapGit>`;

const bdef = `managed implementation in class zbp_i_ticket unique;
define behavior for ZI_TICKET alias Ticket
persistent table ztticket
lock master
{
  create;
  update;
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

  it("a behavior definition of the same name, its files, its XML and its source", () => {
    const result = rename([
      new MemoryFile("zi_ticket.bdef.xml", bdefXML),
      new MemoryFile("zi_ticket.bdef.asbdef", bdef),
    ]);
    expect(Array.from(result.keys()).sort()).to.deep.equal(
      ["zi_case.bdef.asbdef", "zi_case.bdef.xml", "zi_case.ddls.asddls", "zi_case.ddls.xml"]);
    const newXML = result.get("zi_case.bdef.xml")!;
    expect(newXML).to.include("<NAME>ZI_CASE</NAME>");
    expect(newXML).to.include("<HREF>./zi_case/source/main/versions</HREF>");
    expect(newXML).to.include("behaviordefinitions%2Fzi_case</HREF>");
    expect(newXML).to.include("<SOURCE_URI>./zi_case/source/main</SOURCE_URI>");
    expect(newXML.toLowerCase()).to.not.include("zi_ticket");
    expect(result.get("zi_case.bdef.asbdef")).to.include("define behavior for ZI_CASE alias Ticket");
  });

  it("a behavior definition of the same name, EML and the behavior pool", () => {
    const pool = `CLASS zbp_i_ticket DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_ticket.
ENDCLASS.
CLASS zbp_i_ticket IMPLEMENTATION.
ENDCLASS.`;
    const prog = `REPORT zprog_eml.
DATA created TYPE TABLE FOR CREATE zi_ticket.
DATA keys TYPE TABLE FOR READ IMPORT zi_ticket.
READ ENTITIES OF zi_ticket
  ENTITY Ticket ALL FIELDS WITH CORRESPONDING #( keys )
  RESULT DATA(rows).
MODIFY ENTITIES OF ZI_TICKET
  ENTITY Ticket CREATE FIELDS ( title ) WITH created.
COMMIT ENTITIES RESPONSE OF zi_ticket FAILED DATA(failed) REPORTED DATA(reported).
CONVERT KEY OF zi_ticket FROM created TO DATA(key).
WRITE 'zi_ticket'.`;
    const result = rename([
      new MemoryFile("zi_ticket.bdef.xml", bdefXML),
      new MemoryFile("zi_ticket.bdef.asbdef", bdef),
      new MemoryFile("zbp_i_ticket.clas.abap", pool),
      new MemoryFile("zprog_eml.prog.abap", prog),
    ]);
    expect(result.get("zbp_i_ticket.clas.abap")).to.include("FOR BEHAVIOR OF zi_case.");
    expect(result.get("zprog_eml.prog.abap")).to.equal(`REPORT zprog_eml.
DATA created TYPE TABLE FOR CREATE zi_case.
DATA keys TYPE TABLE FOR READ IMPORT zi_case.
READ ENTITIES OF zi_case
  ENTITY Ticket ALL FIELDS WITH CORRESPONDING #( keys )
  RESULT DATA(rows).
MODIFY ENTITIES OF zi_case
  ENTITY Ticket CREATE FIELDS ( title ) WITH created.
COMMIT ENTITIES RESPONSE OF zi_case FAILED DATA(failed) REPORTED DATA(reported).
CONVERT KEY OF zi_case FROM created TO DATA(key).
WRITE 'zi_ticket'.`);
  });

  it("a behavior definition of the same name, a component with the name stays", () => {
    const prog = `REPORT zprog_eml.
TYPES: BEGIN OF ty,
         zi_ticket TYPE i,
       END OF ty.
DATA s TYPE ty.
s-zi_ticket = 1.
READ ENTITIES OF zi_ticket ENTITY zi_ticket ALL FIELDS WITH VALUE #( ( id = 1 ) ) RESULT DATA(rows).`;
    const result = rename([
      new MemoryFile("zi_ticket.bdef.xml", bdefXML),
      new MemoryFile("zi_ticket.bdef.asbdef", bdef),
      new MemoryFile("zprog_eml.prog.abap", prog),
    ]);
    const changed = result.get("zprog_eml.prog.abap")!;
    expect(changed).to.include("s-zi_ticket = 1.");
    expect(changed).to.include("READ ENTITIES OF zi_case ENTITY zi_case ALL FIELDS");
  });

  it("a behavior definition of the same name, the behavior pool XML and its handler methods", () => {
    const pool = `CLASS zbp_i_ticket DEFINITION PUBLIC ABSTRACT FINAL FOR BEHAVIOR OF zi_ticket.
ENDCLASS.
CLASS zbp_i_ticket IMPLEMENTATION.
ENDCLASS.`;
    const locals = `CLASS lhc_ticket DEFINITION INHERITING FROM cl_abap_behavior_handler.
  PRIVATE SECTION.
    METHODS create FOR MODIFY IMPORTING entities FOR CREATE zi_ticket.
    METHODS read FOR READ IMPORTING keys FOR READ zi_ticket RESULT result.
ENDCLASS.
CLASS lhc_ticket IMPLEMENTATION.
  METHOD create.
  ENDMETHOD.
  METHOD read.
  ENDMETHOD.
ENDCLASS.`;
    const poolXML = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZBP_I_TICKET</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>Behavior pool</DESCRIPT>
    <CATEGORY>06</CATEGORY>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
    <CLSDEFINT>ZI_TICKET</CLSDEFINT>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`;
    const result = rename([
      new MemoryFile("zi_ticket.bdef.xml", bdefXML),
      new MemoryFile("zi_ticket.bdef.asbdef", bdef),
      new MemoryFile("zbp_i_ticket.clas.abap", pool),
      new MemoryFile("zbp_i_ticket.clas.locals_imp.abap", locals),
      new MemoryFile("zbp_i_ticket.clas.xml", poolXML),
    ]);
    expect(result.get("zbp_i_ticket.clas.xml")).to.include("<CLSDEFINT>ZI_CASE</CLSDEFINT>");
    const changed = result.get("zbp_i_ticket.clas.locals_imp.abap")!;
    expect(changed).to.include("FOR CREATE zi_case.");
    expect(changed).to.include("FOR READ zi_case RESULT result.");
    expect(changed).to.not.include("zi_ticket");
  });

  it("renaming the BDEF renames the data definition of the same name", () => {
    const reg = new Registry().addFiles([
      new MemoryFile("zi_ticket.ddls.xml", xml),
      new MemoryFile("zi_ticket.ddls.asddls", ddls),
      new MemoryFile("zi_ticket.bdef.xml", bdefXML),
      new MemoryFile("zi_ticket.bdef.asbdef", bdef),
    ]).parse();
    reg.findIssues();
    new Renamer(reg).rename("BDEF", "zi_ticket", "zi_case");
    expect(reg.getObject("DDLS", "ZI_CASE")).to.not.equal(undefined);
    expect(reg.getObject("BDEF", "ZI_CASE")).to.not.equal(undefined);
    expect(reg.getObject("BDEF", "ZI_TICKET")).to.equal(undefined);
  });

});
