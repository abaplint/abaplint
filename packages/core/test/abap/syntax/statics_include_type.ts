import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

function run(statements: string): string[] {
  const code = `REPORT zfoobar.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_pub,
             q TYPE i,
           END OF ty_pub.
  PRIVATE SECTION.
    TYPES: BEGIN OF ty_priv,
             v TYPE i,
           END OF ty_priv.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES: BEGIN OF ty,
         x TYPE i,
       END OF ty.
TYPES ty_tab TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES BEGIN OF ty_outer.
TYPES a TYPE i.
INCLUDE TYPE ty AS g.
TYPES END OF ty_outer.
DATA gs TYPE ty.
FORM bar USING p TYPE ty.
ENDFORM.
FORM foo.
${statements}
ENDFORM.`;
  const reg = new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", code)).parse();
  return reg.findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function structure(include: string, statements: string): string {
  return `
  STATICS BEGIN OF h.
  ${include}
  STATICS END OF h.
  ${statements}`;
}

const SUFFIX = "INCLUDE TYPE ty AS grp RENAMING WITH SUFFIX _s.";

describe("syntax, INCLUDE TYPE inside a structure declared with STATICS", () => {

  const valid: {name: string, code: string}[] = [
    {name: "no additions", code: structure("INCLUDE TYPE ty.", "h-x = 2.")},
    {name: "AS", code: structure("INCLUDE TYPE ty AS grp.", `h-grp-x = 2.
  h-x = 2.
  h-grp = VALUE ty( x = 1 ).`)},
    {name: "AS and RENAMING WITH SUFFIX", code: structure(SUFFIX, `h-grp-x = 2.
  h-x_s = 2.
  h = VALUE #( x_s = 1 ).
  PERFORM bar USING h-grp.`)},
    {name: "the same type twice", code: structure(`INCLUDE TYPE ty AS g1 RENAMING WITH SUFFIX _1.
  INCLUDE TYPE ty AS g2 RENAMING WITH SUFFIX _2.
  STATICS z TYPE i.`, `h-x_1 = h-x_2.
  h-g1 = h-g2.
  h-z = h-g1-x.`)},
    {name: "the suffix keeps the names apart", code: structure("STATICS x TYPE i.\n  " + SUFFIX, "h-x = h-x_s.")},
    {name: "a group in the included type", code: structure("INCLUDE TYPE ty_outer AS o RENAMING WITH SUFFIX _s.", `h-g_s-x = 1.
  h-x_s = 1.
  h-a_s = 1.
  h-o-a = 1.
  h-o-g-x = 1.`)},
    {name: "in a nested structure", code: structure(`STATICS BEGIN OF n.
  ${SUFFIX}
  STATICS END OF n.`, `h-n-grp-x = 2.
  h-n-x_s = 2.`)},
    {name: "in a table with header line", code: `
  STATICS BEGIN OF h OCCURS 3.
  ${SUFFIX}
  STATICS END OF h.
  h-grp-x = 2.
  h-x_s = 2.
  APPEND h.
  READ TABLE h WITH KEY x_s = 1.`},
    {name: "type of a class", code: structure("INCLUDE TYPE lcl=>ty_pub AS grp.", "h-grp-q = h-q.")},
    {name: "INCLUDE STRUCTURE", code: structure("INCLUDE STRUCTURE gs AS grp RENAMING WITH SUFFIX _s.", "h-grp-x = h-x_s.")},
  ];

  for (const v of valid) {
    it(v.name, () => {
      expect(run(v.code)).to.deep.equal([]);
    });
  }

  const invalid: {name: string, code: string, expected: string}[] = [
    {name: "the name without the suffix", code: structure(SUFFIX, "h-x = 2."),
      expected: `Component "x" not found in structure`},
    {name: "the suffix is not added inside the group", code: structure(SUFFIX, "h-grp-x_s = 2."),
      expected: `Component "x_s" not found in structure`},
    {name: "the suffix is not added to the group", code: structure(SUFFIX, "h-grp_s-x = 2."),
      expected: `Component "grp_s" not found in structure`},
    {name: "the group has the name of a component", code: structure("STATICS grp TYPE i.\n  INCLUDE TYPE ty AS grp.", ""),
      expected: `Structure, duplicate field name "GRP", undefined`},
    {name: "private type of a class", code: structure("INCLUDE TYPE lcl=>ty_priv.", ""),
      expected: `Access to private type "TY_PRIV" is not allowed`},
    {name: "table type", code: structure("INCLUDE TYPE ty_tab AS grp.", ""),
      expected: "not structured, ty_tab"},
  ];

  for (const i of invalid) {
    it(i.name, () => {
      expect(run(i.code)).to.deep.equal([i.expected]);
    });
  }

});
