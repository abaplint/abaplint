import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const DEFINITIONS = `REPORT zfoobar.
TYPES: BEGIN OF ty,
         x TYPE i,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
DATA: BEGIN OF gd,
        s TYPE ty,
        t TYPE ty_tab,
        a TYPE i,
        r TYPE REF TO ty,
        BEGIN OF n,
          m TYPE ty,
        END OF n,
      END OF gd.
INTERFACE lif.
  CONSTANTS: BEGIN OF const,
               x TYPE i VALUE 1,
             END OF const.
  DATA idata TYPE ty.
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    TYPES ty_public TYPE ty.
    CLASS-DATA at TYPE ty.
    CLASS-DATA struc LIKE gd.
    DATA it TYPE ty.
    DATA next TYPE REF TO lcl.
    DATA dref TYPE REF TO ty.
  PRIVATE SECTION.
    CLASS-DATA priv TYPE ty.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
DATA go TYPE REF TO lcl.
DATA gi TYPE REF TO lif.
DATA gr TYPE REF TO ty.
DATA gany TYPE REF TO data.
DATA gtab TYPE ty_tab.
DATA ghead TYPE ty_tab WITH HEADER LINE.
DATA: BEGIN OF gw,
        h TYPE REF TO lcl,
      END OF gw.
FIELD-SYMBOLS <s> TYPE ty.
FIELD-SYMBOLS <d> LIKE gd.
FIELD-SYMBOLS <any> TYPE any.
`;

function issues(code: string): string[] {
  const reg = new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", DEFINITIONS + code)).parse();
  return reg.findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function data(operand: string, statement = "h-x = 1."): string {
  return `DATA BEGIN OF h.
INCLUDE STRUCTURE ${operand}.
DATA END OF h.
${statement}`;
}

function types(operand: string): string {
  return `TYPES BEGIN OF ty_h.
INCLUDE STRUCTURE ${operand}.
TYPES END OF ty_h.
DATA h TYPE ty_h.
h-x = 1.`;
}

function statics(operand: string): string {
  return `FORM foo.
  STATICS BEGIN OF h.
  INCLUDE STRUCTURE ${operand}.
  STATICS END OF h.
  h-x = 1.
ENDFORM.`;
}

describe("syntax, the data object behind INCLUDE STRUCTURE", () => {

  const operands = [
    "gd-s", "gd-n-m", "ghead", "<s>", "<d>-s",
    "lcl=>at", "lcl=>struc-s", "lcl=>struc-n-m", "lif=>const", "lcl=>lif~const",
    "go->it", "go->at", "go->struc-s", "go->lif~idata", "gi->idata", "gi->const", "go->next->it", "gw-h->it",
    "gr->*", "gd-r->*", "go->dref->*", "go->struc-r->*",
  ];
  for (const o of operands) {
    it(o + ", DATA, TYPES and STATICS", () => {
      expect(issues(data(o))).to.deep.equal([]);
      expect(issues(types(o))).to.deep.equal([]);
      expect(issues(statics(o))).to.deep.equal([]);
    });
  }

  const valid: {name: string, code: string}[] = [
    {name: "AS and RENAMING WITH SUFFIX", code: data("gd-s AS grp RENAMING WITH SUFFIX _s", "h-grp-x = h-x_s.")},
    {name: "AS and RENAMING WITH SUFFIX, dereferenced", code: data("gr->* AS grp RENAMING WITH SUFFIX _s", "h-grp-x = h-x_s.")},
    {name: "AS and RENAMING WITH SUFFIX, header line", code: data("ghead AS grp RENAMING WITH SUFFIX _s", "h-grp-x = h-x_s.")},
    {name: "a data object before a type with the same name", code: `DATA foo TYPE ty.
TYPES: BEGIN OF foo,
         y TYPE i,
       END OF foo.
${data("foo")}`},
    {name: "a name with a dash", code: `DATA foo-bar TYPE ty.
${data("foo-bar")}`},
    {name: "parameters of a subroutine", code: `FORM foo USING p LIKE gd q TYPE REF TO ty.
  ${data("p-s")}
  DATA BEGIN OF i.
  INCLUDE STRUCTURE q->*.
  DATA END OF i.
  i-x = 1.
ENDFORM.`},
    {name: "attribute of a void class", code: data("cl_void=>attr-comp", "h-something = 1.")},
  ];
  for (const v of valid) {
    it(v.name, () => {
      expect(issues(v.code)).to.deep.equal([]);
    });
  }

  const invalid: {operand: string, expected: string}[] = [
    {operand: "gd", expected: `Component "x" not found in structure`},
    {operand: "gd-t", expected: "not structured, gd-t"},
    {operand: "gd-a", expected: "not structured, gd-a"},
    {operand: "gd-r", expected: "not structured, gd-r"},
    {operand: "gd-nope", expected: `Component "nope" not found in structure`},
    {operand: "gtab", expected: "not structured, gtab"},
    {operand: "go", expected: "not structured, go"},
    {operand: "gany->*", expected: "not structured, gany->*"},
    {operand: "<any>", expected: "not structured, <any>"},
    {operand: "lcl=>priv", expected: `Attribute "priv" is private and cannot be accessed`},
    {operand: "lcl=>nope", expected: `Attribute or constant "nope" not found in "lcl"`},
    {operand: "lcl=>ty_public", expected: `Attribute or constant "ty_public" not found in "lcl"`},
    {operand: "go->*", expected: "Not a data reference, cannot be dereferenced"},
  ];
  for (const i of invalid) {
    it(i.operand + ", error", () => {
      expect(issues(data(i.operand))).to.deep.equal([i.expected]);
    });
  }

  it("a table expression is not possible", () => {
    expect(issues(data("gtab[ 1 ]")).some(m => m.startsWith("Statement does not exist"))).to.equal(true);
  });

});
