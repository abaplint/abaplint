import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";
import {Version} from "../../../src/version";

function run(code: string): string[] {
  const config = Config.getDefault(Version.v758).get();
  config.rules = {check_syntax: true, parser_error: true, unknown_types: true, structure: true};
  config.syntax.errorNamespace = "^(Z|LCL|LIF|TY|A|B)";
  const reg = new Registry(new Config(JSON.stringify(config)))
    .addFile(new MemoryFile("zfoobar.prog.abap", "REPORT zfoobar.\n" + code)).parse();
  return reg.findIssues().map(i => i.getMessage());
}

const LCL = `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    DATA at TYPE i.
    METHODS m RETURNING VALUE(r) TYPE i.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
  ENDMETHOD.
ENDCLASS.
`;

const CONSTANT = "CONSTANTS: BEGIN OF a-b, c TYPE i VALUE 1, END OF a-b.\n";

const REFS = "DATA o TYPE REF TO object.\nDATA d TYPE REF TO data.\n";

// "a-b-c" with REF TO data outside and REF TO object inside of the FORM
const DASHED_OUTSIDE = `${REFS}DATA: BEGIN OF a-b, c TYPE REF TO data, g TYPE i, END OF a-b.
FORM foo.
  DATA: BEGIN OF a, BEGIN OF b, c TYPE REF TO object, d TYPE i, END OF b, END OF a.
`;
const DASHED_INSIDE = `${REFS}DATA: BEGIN OF a, BEGIN OF b, c TYPE REF TO data, g TYPE i, END OF b, END OF a.
FORM foo.
  DATA: BEGIN OF a-b, c TYPE REF TO object, d TYPE i, END OF a-b.
`;

describe("syntax, structures with a dash in the name", () => {

  const statements: {name: string, code: string}[] = [
    {name: "target", code: "a-b-c = 1."},
    {name: "source", code: "x = a-b-c + 1."},
    {name: "whole structure", code: "CLEAR a-b.\na-b = a-b."},
    {name: "LIKE", code: "DATA y LIKE a-b-c.\nDATA z LIKE a-b.\ny = 1.\nz-c = 1."},
    {name: "INCLUDE STRUCTURE", code: `DATA BEGIN OF z.
INCLUDE STRUCTURE a-b.
DATA END OF z.
z-c = 1.`},
    {name: "offset and length", code: "a-b-s+0(1) = 'A'.\nWRITE a-b-s+1(1)."},
    {name: "PERFORM", code: "PERFORM bar USING a-b-c CHANGING a-b-c."},
    {name: "SELECT", code: "SELECT SINGLE mandt FROM t000 WHERE mandt = @a-b-s INTO @a-b-s."},
    {name: "internal table", code: `DATA t LIKE TABLE OF a-b.
APPEND a-b TO t.
LOOP AT t INTO a-b WHERE c = a-b-c.
ENDLOOP.
READ TABLE t INTO a-b WITH KEY c = a-b-c.`},
    {name: "expressions", code: "a-b = VALUE #( c = a-b-c ).\nx = COND #( WHEN a-b-c = 1 THEN a-b-c )."},
    {name: "references", code: "DATA(r) = REF #( a-b ).\nr->c = 1."},
    {name: "structure with the first part of the name", code: "DATA: BEGIN OF a, x TYPE i, END OF a.\na-x = 1.\na-b-c = 1."},
  ];

  for (const keyword of ["DATA", "STATICS"]) {
    for (const {name, code} of statements) {
      it(`${keyword}, ${name}`, () => {
        expect(run(`FORM foo.
${keyword}: BEGIN OF a-b, c TYPE i, s TYPE c LENGTH 3, END OF a-b.
DATA x TYPE i.
${code}
ENDFORM.
FORM bar USING p TYPE i CHANGING q TYPE i.
ENDFORM.`)).to.deep.equal([]);
      });
    }

    it(`${keyword}, unknown component`, () => {
      expect(run(`FORM foo.
${keyword}: BEGIN OF a-b, c TYPE i, END OF a-b.
a-b-nope = 1.
ENDFORM.`)).to.deep.equal([`Component "nope" not found in structure`]);
    });
  }

  const valid: {name: string, code: string}[] = [
    {name: "STATICS, nested structure", code: `FORM foo.
  STATICS: BEGIN OF a, BEGIN OF b-x, c TYPE i, END OF b-x, END OF a.
  a-b-x-c = 1.
ENDFORM.`},
    {name: "STATICS, dashes on all levels", code: `FORM foo.
  STATICS: BEGIN OF a-b, BEGIN OF b-x, c-d TYPE i, END OF b-x, END OF a-b.
  a-b-b-x-c-d = a-b-b-x-c-d + 1.
ENDFORM.`},
    {name: "two dashes", code: `DATA: BEGIN OF a-b-c, d TYPE i, END OF a-b-c.
a-b-c-d = a-b-c-d + 1.`},
    {name: "names that start with the same names", code: `DATA a-b-c TYPE i.
DATA: BEGIN OF a-b, d TYPE i, END OF a-b.
a-b-c = a-b-d.
a-b-d = a-b-c.`},
    {name: "header line", code: `DATA: BEGIN OF a-b OCCURS 0, c TYPE i, END OF a-b.
a-b-c = 1.
APPEND a-b.
SORT a-b BY c.
CLEAR a-b[].
a-b[ 1 ]-c = lines( a-b[] ).`},
    {name: "dictionary structure", code: "DATA a-b TYPE t000.\na-b-mandt = '1'."},
    {name: "internal table", code: `DATA a-b TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA x TYPE i.
APPEND 1 TO a-b.
a-b[ 1 ] = 1.
x = a-b[ 1 ].
LOOP AT a-b INTO x.
ENDLOOP.`},
    {name: "RANGES", code: `DATA x TYPE i.
RANGES a-b FOR x.
a-b-low = 1.
APPEND a-b.
IF x IN a-b.
ENDIF.`},
    {name: "object references", code: LCL + `DATA a-b TYPE REF TO lcl.
DATA: BEGIN OF a-c, o TYPE REF TO lcl, END OF a-c.
CREATE OBJECT a-b.
a-c-o = a-b.
a-b->at = a-c-o->at.
a-c-o->at = a-b->m( ) + a-c-o->m( ).
CALL METHOD a-b->m.
CALL METHOD a-c-o->m.`},
    {name: "data references", code: `DATA a-b TYPE REF TO t000.
a-b->mandt = '1'.
WRITE a-b->mandt.`},
    {name: "parameters of a FORM", code: `FORM foo USING a-b TYPE t000 CHANGING a-c TYPE t000.
  a-c-mandt = a-b-mandt.
ENDFORM.`},
    {name: "STRUCTURE of a parameter", code: `DATA: BEGIN OF a-b, x TYPE i, BEGIN OF s, k TYPE i, END OF s, END OF a-b.
FORM foo USING p STRUCTURE a-b q STRUCTURE a-b-s.
  p-x = q-k.
ENDFORM.`},
    {name: "INCLUDE STRUCTURE with a component", code: `DATA: BEGIN OF a-b, x TYPE i, BEGIN OF s, k TYPE i, END OF s, END OF a-b.
DATA BEGIN OF z.
INCLUDE STRUCTURE a-b-s.
DATA END OF z.
TYPES BEGIN OF ty.
INCLUDE STRUCTURE a-b-s.
TYPES END OF ty.
DATA y TYPE ty.
z-k = y-k.`},
    {name: "in a method", code: `DATA: BEGIN OF a-b, c TYPE i, END OF a-b.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS m.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD m.
    a-b-c = 1.
  ENDMETHOD.
ENDCLASS.`},
    {name: "constant as a value, a length and an offset", code: CONSTANT + `DATA x TYPE i VALUE a-b-c.
DATA y TYPE c LENGTH a-b-c.
DATA z(a-b-c) TYPE c.
DATA t TYPE c LENGTH 9.
t+0(a-b-c) = t+a-b-c(1).`},
    {name: "constant, nested structure", code: `CONSTANTS: BEGIN OF a, BEGIN OF b-x, c TYPE i VALUE 1, END OF b-x, END OF a.
DATA x TYPE i VALUE a-b-x-c.
DATA y TYPE c LENGTH a-b-x-c.
x = a-b-x-c.`},
    {name: "SELECT-OPTIONS and PARAMETERS", code: `DATA: BEGIN OF a-b, x TYPE i, y TYPE c LENGTH 5, END OF a-b.
SELECT-OPTIONS s FOR a-b-x.
PARAMETERS p LIKE a-b-y.`},
    {name: "a structure of the FORM hides the dashed name", code: DASHED_OUTSIDE + "a-b-c = o.\nENDFORM."},
    {name: "the dashed name has the component", code: DASHED_OUTSIDE + "a-b-g = 1.\nENDFORM."},
    {name: "the dashed name of the FORM hides a structure", code: DASHED_INSIDE + "a-b-c = o.\nENDFORM."},
    {name: "a field of the FORM with the first part of the name", code: `DATA: BEGIN OF a-b, c TYPE i, END OF a-b.
FORM foo.
  DATA a TYPE i.
  a-b-c = 1.
ENDFORM.`},
  ];
  for (const {name, code} of valid) {
    it("valid, " + name, () => {
      expect(run(code)).to.deep.equal([]);
    });
  }

  const invalid: {name: string, code: string, message: string}[] = [
    {name: "a structure of the FORM hides the dashed name", code: DASHED_OUTSIDE + "a-b-c = d.\nENDFORM.",
      message: "Incompatible types"},
    {name: "the dashed name of the FORM hides a structure", code: DASHED_INSIDE + "a-b-c = d.\nENDFORM.",
      message: "Incompatible types"},
    {name: "component only in the hidden structure", code: DASHED_INSIDE + "a-b-g = 1.\nENDFORM.",
      message: `Component "g" not found in structure`},
    {name: "constant as a target", code: CONSTANT + "a-b-c = 2.",
      message: `"a-b" cannot be modified, it is readonly`},
    {name: "component of another level behind STRUCTURE", code: `DATA: BEGIN OF a-b, x TYPE i, BEGIN OF s, k TYPE i, END OF s, END OF a-b.
FORM foo USING p STRUCTURE a-b-s.
  p-x = 1.
ENDFORM.`, message: `Component "x" not found in structure`},
    {name: "component of another level behind INCLUDE STRUCTURE", code: `DATA: BEGIN OF a-b, x TYPE i, BEGIN OF s, k TYPE i, END OF s, END OF a-b.
DATA BEGIN OF z.
INCLUDE STRUCTURE a-b-s.
DATA END OF z.
z-x = 1.`, message: `Component "x" not found in structure`},
    {name: "substring of a structure that does not start with a character field", code: `DATA: BEGIN OF a-b, x TYPE i, y TYPE c LENGTH 5, END OF a-b.
a-b+4(1) = 'A'.`, message: ""},
  ];
  for (const {name, code, message} of invalid) {
    it("invalid, " + name, () => {
      const issues = run(code);
      expect(issues.length).to.equal(1);
      expect(issues[0]).to.include(message);
    });
  }

});
