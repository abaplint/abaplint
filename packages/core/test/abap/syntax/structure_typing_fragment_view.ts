import {expect} from "chai";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {getABAPObjects} from "../../get_abap";

function field(name: string, datatype: string, leng: string): string {
  return `<DD03P><FIELDNAME>${name}</FIELDNAME><DATATYPE>${datatype}</DATATYPE><LENG>${leng}</LENG></DD03P>`;
}

function tabl(name: string, fields: string[]): string {
  return `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>${name}</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>INTTAB</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
${fields.join("\n")}
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;
}

// the layouts of BAPIRET2 and BAPIRETURN: 502 character-like characters then an INT4 in ZRET2,
// ZRETURN is purely character-like with 452 characters
const zret2 = tabl("ZRET2", [
  field("TYPE", "CHAR", "000001"),
  field("ID", "CHAR", "000020"),
  field("NUMBER", "NUMC", "000003"),
  field("MESSAGE", "CHAR", "000220"),
  field("LOG_NO", "CHAR", "000020"),
  field("LOG_MSG_NO", "NUMC", "000006"),
  field("MESSAGE_V1", "CHAR", "000050"),
  field("MESSAGE_V2", "CHAR", "000050"),
  field("MESSAGE_V3", "CHAR", "000050"),
  field("MESSAGE_V4", "CHAR", "000050"),
  field("PARAMETER", "CHAR", "000032"),
  field("ROW", "INT4", "000010"),
  field("FIELD", "CHAR", "000030"),
  field("SYSTEM", "CHAR", "000010"),
]);

const zreturn = tabl("ZRETURN", [
  field("TYPE", "CHAR", "000001"),
  field("CODE", "CHAR", "000005"),
  field("MESSAGE", "CHAR", "000220"),
  field("LOG_NO", "CHAR", "000020"),
  field("LOG_MSG_NO", "NUMC", "000006"),
  field("MESSAGE_V1", "CHAR", "000050"),
  field("MESSAGE_V2", "CHAR", "000050"),
  field("MESSAGE_V3", "CHAR", "000050"),
  field("MESSAGE_V4", "CHAR", "000050"),
]);

function run(abap: string): string[] {
  const reg = new Registry();
  reg.addFile(new MemoryFile("zret2.tabl.xml", zret2));
  reg.addFile(new MemoryFile("zreturn.tabl.xml", zreturn));
  reg.addFile(new MemoryFile("zfoobar.prog.abap", abap));
  reg.parse();
  const ret: string[] = [];
  for (const obj of getABAPObjects(reg)) {
    for (const file of obj.getABAPFiles()) {
      if (file.getStructure() === undefined) {
        throw new Error("parser error");
      }
    }
    ret.push(...new SyntaxLogic(reg, obj).run().issues.map(i => i.getMessage()));
  }
  return ret;
}

const error = "PERFORM parameter type not compatible, p";

// The classic STRUCTURE typing is a casting, the fragment view of the actual parameter must start with the
// fragment view of the formal one: neighbouring c, n, d and t fields form one character-like fragment, so
// the lengths of the single components do not matter. Before, the components were compared one by one, a c
// field against an n field passed as a conversion of any length, but c against c needed the same length, that
// is why a local layout like "c LENGTH 20" against "n LENGTH 5" passed and the DDIC structures did not
describe("syntax.ts, STRUCTURE typing, Unicode fragment view", () => {

  it("TABLES, BAPIRET2 layout with header line to STRUCTURE of the BAPIRETURN layout", () => {
    expect(run(`
REPORT ztest.
DATA lt TYPE STANDARD TABLE OF zret2 WITH HEADER LINE.
PERFORM foo TABLES lt.
FORM foo TABLES p STRUCTURE zreturn.
ENDFORM.`)).to.deep.equal([]);
  });

  it("USING, BAPIRET2 layout to STRUCTURE of the BAPIRETURN layout", () => {
    expect(run(`
REPORT ztest.
DATA ls TYPE zret2.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE zreturn.
ENDFORM.`)).to.deep.equal([]);
  });

  it("error, TABLES, actual row too short, BAPIRETURN layout to STRUCTURE of the BAPIRET2 layout", () => {
    expect(run(`
REPORT ztest.
DATA lt TYPE STANDARD TABLE OF zreturn WITH HEADER LINE.
PERFORM foo TABLES lt.
FORM foo TABLES p STRUCTURE zret2.
ENDFORM.`)).to.deep.equal([error]);
  });

  it("local TYPES, c against n of other lengths, passed before as well", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 1, b TYPE c LENGTH 20, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 1, b TYPE n LENGTH 5, END OF ty_formal.
DATA lt TYPE STANDARD TABLE OF ty_source WITH HEADER LINE.
PERFORM foo TABLES lt.
FORM foo TABLES p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([]);
  });

  it("local TYPES, c against c of other lengths", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 1, b TYPE c LENGTH 20, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 1, b TYPE c LENGTH 5, END OF ty_formal.
DATA lt TYPE STANDARD TABLE OF ty_source WITH HEADER LINE.
PERFORM foo TABLES lt.
FORM foo TABLES p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([]);
  });

  it("local TYPES, the BAPIRET2 and BAPIRETURN layouts", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_ret2,
         type TYPE c LENGTH 1, id TYPE c LENGTH 20, number TYPE n LENGTH 3, message TYPE c LENGTH 220,
         log_no TYPE c LENGTH 20, log_msg_no TYPE n LENGTH 6, v1 TYPE c LENGTH 50, v2 TYPE c LENGTH 50,
         v3 TYPE c LENGTH 50, v4 TYPE c LENGTH 50, parameter TYPE c LENGTH 32, row TYPE i,
         field TYPE c LENGTH 30, system TYPE c LENGTH 10,
       END OF ty_ret2.
TYPES: BEGIN OF ty_return,
         type TYPE c LENGTH 1, code TYPE c LENGTH 5, message TYPE c LENGTH 220, log_no TYPE c LENGTH 20,
         log_msg_no TYPE n LENGTH 6, v1 TYPE c LENGTH 50, v2 TYPE c LENGTH 50, v3 TYPE c LENGTH 50,
         v4 TYPE c LENGTH 50,
       END OF ty_return.
DATA lt TYPE STANDARD TABLE OF ty_ret2 WITH HEADER LINE.
PERFORM foo TABLES lt.
FORM foo TABLES p STRUCTURE ty_return.
ENDFORM.`)).to.deep.equal([]);
  });

  it("the last formal fragment is the start of a longer character-like fragment, after an integer", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 2, i TYPE i, b TYPE c LENGTH 10, d TYPE d, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE n LENGTH 2, i TYPE i, b TYPE c LENGTH 4, END OF ty_formal.
DATA ls TYPE ty_source.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([]);
  });

  it("error, the formal structure continues with an integer where the actual one is character-like", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 1, b TYPE c LENGTH 20, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 1, b TYPE c LENGTH 5, i TYPE i, END OF ty_formal.
DATA ls TYPE ty_source.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([error]);
  });

  it("error, character-like fragment in front of an integer differs", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 2, i TYPE i, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 1, i TYPE i, END OF ty_formal.
DATA ls TYPE ty_source.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([error]);
  });

  it("error, packed against integer", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 4, p TYPE p LENGTH 4, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 4, i TYPE i, END OF ty_formal.
DATA ls TYPE ty_source.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([error]);
  });

  it("error, alignment gap in front of a substructure with an integer", () => {
    // in ty_source the substructure starts at byte 4, after an alignment gap, in ty_formal "b" starts at byte 2
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_sub, b TYPE c LENGTH 1, i TYPE i, END OF ty_sub.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 1, sub TYPE ty_sub, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 1, b TYPE c LENGTH 1, i TYPE i, END OF ty_formal.
DATA ls TYPE ty_source.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([error]);
  });

  it("USING a field and literal with a void component", () => {
    expect(run(`REPORT ztest.
DATA: BEGIN OF st, donem TYPE mcperiod, sira TYPE n LENGTH 4, defter TYPE c LENGTH 2, END OF st.
DATA key TYPE c LENGTH 12.
PERFORM foo USING key.
PERFORM foo USING '*           '.
FORM foo USING p STRUCTURE st.
  WRITE p-donem.
ENDFORM.`)).to.deep.equal([]);
  });

  it("TABLES with void components", () => {
    expect(run(`REPORT ztest.
DATA: BEGIN OF generic1, nkuli LIKE klpa-nkuli, reason TYPE c, argumt(12) TYPE c,
      bukrs LIKE klpa-nbukr, END OF generic1.
DATA: BEGIN OF ivend OCCURS 500, lifnr LIKE lfa1-lifnr, bukrs LIKE lfb1-bukrs,
      name1 LIKE lfa1-name1, END OF ivend.
PERFORM foo TABLES ivend.
FORM foo TABLES sellall STRUCTURE generic1.
  WRITE sellall-nkuli.
ENDFORM.`)).to.deep.equal([]);
  });

  it("void component, compared component by component as before", () => {
    expect(run(`
REPORT ztest.
TYPES: BEGIN OF ty_source, a TYPE c LENGTH 1, b TYPE mara-matnr, END OF ty_source.
TYPES: BEGIN OF ty_formal, a TYPE c LENGTH 1, b TYPE c LENGTH 5, END OF ty_formal.
DATA ls TYPE ty_source.
PERFORM foo USING ls.
FORM foo USING p STRUCTURE ty_formal.
ENDFORM.`)).to.deep.equal([]);
  });

});
