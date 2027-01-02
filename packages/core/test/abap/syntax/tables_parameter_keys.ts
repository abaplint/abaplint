import {expect} from "chai";
import {runMulti, runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty,
         a TYPE i,
         c TYPE c LENGTH 3,
         b TYPE i,
       END OF ty.
TYPES default_key TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES sorted_key TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES hashed_key TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a WITH UNIQUE HASHED KEY k COMPONENTS b.
TYPES empty_key TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES no_key TYPE STANDARD TABLE OF ty.
TYPES only_secondary TYPE STANDARD TABLE OF ty WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
DATA wa TYPE ty.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

const standard = [
  "SORT tab.",
  "APPEND wa TO tab.",
  "APPEND tab.",
  "INSERT TABLE tab.",
  "READ TABLE tab INTO wa INDEX 1.",
  "CLEAR tab-a. wa = tab. tab = wa.",
  "DATA other TYPE sorted_key. other = tab[]. tab[] = other.",
];

// the name of the key is checked in these
const checkedKey = [
  "LOOP AT tab TRANSPORTING NO FIELDS USING KEY k WHERE b = 1. ENDLOOP.",
  "DELETE tab USING KEY k WHERE b = 1.",
];

const secondaryKey = [
  ...checkedKey,
  "READ TABLE tab INTO wa WITH TABLE KEY k COMPONENTS b = 1.",
  "wa = tab[ KEY k b = 1 ].",
  "DATA(copy) = tab[]. LOOP AT copy INTO wa USING KEY k WHERE b = 1. ENDLOOP.",
];

const types: {[name: string]: {secondary: boolean}} = {
  "default_key": {secondary: false},
  "sorted_key": {secondary: true},
  "hashed_key": {secondary: true},
  "empty_key": {secondary: true},
  "no_key": {secondary: false},
  "only_secondary": {secondary: true},
};

const typings: {[name: string]: (type: string) => {data: string, typing: string}} = {
  "TYPE": type => ({data: "", typing: `TYPE ${type}`}),
  "LIKE": type => ({data: `DATA d TYPE ${type}.`, typing: "LIKE d"}),
  "LIKE []": type => ({data: `DATA d TYPE ${type} WITH HEADER LINE.`, typing: "LIKE d[]"}),
  "LIKE a component": type => ({data: `DATA: BEGIN OF struc, comp TYPE ${type}, END OF struc.`, typing: "LIKE struc-comp"}),
};

describe("syntax, a TABLES parameter of a subroutine has the keys of its table type", () => {
  for (const [name, declare] of Object.entries(typings)) {
    for (const [type, {secondary}] of Object.entries(types)) {
      const {data, typing} = declare(type);
      const code = (statement: string) => `${data}
FORM foo TABLES tab ${typing}.
${statement}
ENDFORM.`;

      for (const statement of standard) {
        it(`ok, ${name}, ${type}, ${statement}`, () => {
          expect(run(code(statement))).to.deep.equal([]);
        });
      }

      for (const statement of secondary ? secondaryKey : []) {
        it(`ok, ${name}, ${type}, ${statement}`, () => {
          expect(run(code(statement))).to.deep.equal([]);
        });
      }

      for (const statement of secondary ? [] : checkedKey) {
        it(`error, ${name}, ${type}, ${statement}`, () => {
          expect(run(code(statement))).to.deep.equal(["Key k not found in table type"]);
        });
      }
    }
  }

  for (const type of Object.keys(types)) {
    it(`ok, PERFORM with an actual parameter of the same type, ${type}`, () => {
      expect(run(`DATA d TYPE ${type}.
DATA h TYPE ${type} WITH HEADER LINE.
PERFORM foo TABLES d.
PERFORM foo TABLES h.
PERFORM foo TABLES h[].
FORM foo TABLES tab TYPE ${type}.
  PERFORM foo TABLES tab.
ENDFORM.`)).to.deep.equal([]);
    });
  }
});

function functionGroup(statement: string): string[] {
  const xml = (serializer: string, values: string) => `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="${serializer}" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>${values}</asx:values>
 </asx:abap>
</abapGit>`;

  return runMulti([
    {filename: "zfoo_row.tabl.xml", contents: xml("LCL_OBJECT_TABL", `
<DD02V><TABNAME>ZFOO_ROW</TABNAME><DDLANGUAGE>E</DDLANGUAGE><TABCLASS>INTTAB</TABCLASS><EXCLASS>1</EXCLASS></DD02V>
<DD03P_TABLE>
<DD03P><FIELDNAME>A</FIELDNAME><ADMINFIELD>0</ADMINFIELD><INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE>
<LENG>000010</LENG><MASK>  INT4</MASK></DD03P>
<DD03P><FIELDNAME>B</FIELDNAME><ADMINFIELD>0</ADMINFIELD><INTTYPE>X</INTTYPE><INTLEN>000004</INTLEN><DATATYPE>INT4</DATATYPE>
<LENG>000010</LENG><MASK>  INT4</MASK></DD03P>
</DD03P_TABLE>`)},
    {filename: "zfoo_tab.ttyp.xml", contents: xml("LCL_OBJECT_TTYP", `
<DD40V><TYPENAME>ZFOO_TAB</TYPENAME><DDLANGUAGE>E</DDLANGUAGE><ROWTYPE>ZFOO_ROW</ROWTYPE><ROWKIND>S</ROWKIND>
<DATATYPE>STRU</DATATYPE><ACCESSMODE>T</ACCESSMODE><KEYDEF>D</KEYDEF><KEYKIND>N</KEYKIND></DD40V>
<DD42V><DD42V><TYPENAME>ZFOO_TAB</TYPENAME><SECKEYNAME>K</SECKEYNAME><KEYFDPOS>0001</KEYFDPOS><ROWTYPEPOS>0002</ROWTYPEPOS>
<KEYFIELD>B</KEYFIELD></DD42V></DD42V>
<DD43V><DD43V><TYPENAME>ZFOO_TAB</TYPENAME><SECKEYNAME>K</SECKEYNAME><ACCESSMODE>S</ACCESSMODE><KIND>N</KIND></DD43V></DD43V>`)},
    {filename: "zfugr_test.fugr.xml", contents: xml("LCL_OBJECT_FUGR", `
<AREAT>test</AREAT>
<INCLUDES><SOBJ_NAME>LZFUGR_TESTTOP</SOBJ_NAME><SOBJ_NAME>SAPLZFUGR_TEST</SOBJ_NAME></INCLUDES>
<FUNCTIONS><item><FUNCNAME>ZFOO</FUNCNAME><SHORT_TEXT>test</SHORT_TEXT>
<TABLES><RSTBL><PARAMETER>TAB</PARAMETER><TYP>ZFOO_TAB</TYP></RSTBL></TABLES></item></FUNCTIONS>`)},
    {filename: "zfugr_test.fugr.lzfugr_testtop.abap", contents: "FUNCTION-POOL zfugr_test."},
    {filename: "zfugr_test.fugr.saplzfugr_test.abap", contents: "INCLUDE lzfugr_testtop.\nINCLUDE lzfugr_testuxx."},
    {filename: "zfugr_test.fugr.zfoo.abap", contents: `FUNCTION zfoo.
  DATA wa TYPE zfoo_row.
  ${statement}
ENDFUNCTION.`},
  ]).map(i => i.getMessage());
}

describe("syntax, a TABLES parameter of a function module has the keys of its table type", () => {
  const ok = [
    "LOOP AT tab INTO wa USING KEY k WHERE b = 1. ENDLOOP.",
    "READ TABLE tab INTO wa WITH TABLE KEY k COMPONENTS b = 1.",
    "APPEND tab.",
    "SORT tab.",
    "CLEAR tab-a.",
    "DATA(copy) = tab[]. LOOP AT copy INTO wa USING KEY k WHERE b = 1. ENDLOOP.",
  ];
  for (const statement of ok) {
    it(`ok, ${statement}`, () => {
      expect(functionGroup(statement)).to.deep.equal([]);
    });
  }

  it("error, a key that the table type does not have", () => {
    expect(functionGroup("LOOP AT tab INTO wa USING KEY foobar WHERE b = 1. ENDLOOP."))
      .to.deep.equal(["Key foobar not found in table type"]);
  });
});
