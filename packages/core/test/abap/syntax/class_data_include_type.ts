import {expect} from "chai";
import {Config} from "../../../src/config";
import {Registry} from "../../../src/registry";
import {MemoryFile} from "../../../src/files/memory_file";

const KEYS = new Set(["parser_error", "structure", "check_syntax", "unknown_types"]);

const TYPES = `REPORT zfoobar.
CLASS lcl_types DEFINITION.
  PUBLIC SECTION.
    TYPES: BEGIN OF ty_pub,
             q TYPE i,
           END OF ty_pub.
  PRIVATE SECTION.
    TYPES: BEGIN OF ty_priv,
             v TYPE i,
           END OF ty_priv.
ENDCLASS.
CLASS lcl_types IMPLEMENTATION.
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
`;

function issues(code: string): string[] {
  const reg = new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", TYPES + code)).parse();
  return reg.findIssues().filter(i => KEYS.has(i.getKey())).map(i => i.getMessage());
}

function structure(components: string, addition = ""): string {
  return `CLASS-DATA BEGIN OF h${addition}.
    ${components}
    CLASS-DATA END OF h.`;
}

function inClass(definition: string, statements: string, outside = ""): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA attr TYPE ty.
    ${definition}
    CLASS-METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    ${statements}
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>foo( ).
  ${outside}`;
}

const SUFFIX = "INCLUDE TYPE ty AS grp RENAMING WITH SUFFIX _s.";

describe("syntax, INCLUDE TYPE and INCLUDE STRUCTURE inside a structure declared with CLASS-DATA", () => {

  const valid: {name: string, code: string}[] = [
    {name: "no additions", code: inClass(structure("INCLUDE TYPE ty."), "h-x = 2.", "lcl=>h-x = 2.")},
    {name: "AS", code: inClass(structure("INCLUDE TYPE ty AS grp."), `h-grp-x = 2.
    h-x = 2.
    h-grp = VALUE ty( x = 1 ).`)},
    {name: "AS and RENAMING WITH SUFFIX", code: inClass(structure(SUFFIX), `h-grp-x = 2.
    h = VALUE #( x_s = 1 ).`, `lcl=>h-grp-x = 1.
  lcl=>h-x_s = 1.`)},
    {name: "the same type twice, next to other components", code: inClass(structure(`CLASS-DATA a TYPE i.
    INCLUDE TYPE ty AS g1 RENAMING WITH SUFFIX _1.
    INCLUDE TYPE ty AS g2 RENAMING WITH SUFFIX _2.
    CLASS-DATA x TYPE i VALUE 2.`), `h-x_1 = h-x_2.
    h-g1 = h-g2.
    h-a = h-x.`)},
    {name: "a group in the included type", code: inClass(structure("INCLUDE TYPE ty_outer AS o RENAMING WITH SUFFIX _s."), `h-g_s-x = 1.
    h-a_s = 1.
    h-o-g-x = 1.`)},
    {name: "in a nested structure", code: inClass(structure(`CLASS-DATA BEGIN OF n.
    ${SUFFIX}
    CLASS-DATA END OF n.`), `h-n-grp-x = 2.
    h-n-x_s = 2.`)},
    {name: "type of another class", code: inClass(structure("INCLUDE TYPE lcl_types=>ty_pub AS grp."), "h-grp-q = h-q.")},
    {name: "INCLUDE STRUCTURE with a variable", code: inClass(structure("INCLUDE STRUCTURE gs AS grp RENAMING WITH SUFFIX _s."), "h-grp-x = h-x_s.")},
    {name: "INCLUDE STRUCTURE with an attribute of the class", code: inClass(structure("INCLUDE STRUCTURE attr."), "h-x = 1.")},
    {name: "READ-ONLY, changed inside the class", code: inClass(structure("INCLUDE TYPE ty.", " READ-ONLY"), "h-x = 1.")},
    {name: "void type", code: inClass(structure("INCLUDE TYPE cl_void=>ty."), "h-something = 1.", "lcl=>h-something = 1.")},
    {name: "in an interface", code: `INTERFACE lif.
  ${structure(SUFFIX)}
ENDINTERFACE.
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif.
    CLASS-METHODS foo.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    lif~h-grp-x = 1.
    lcl=>lif~h-x_s = 1.
  ENDMETHOD.
ENDCLASS.`},
  ];

  for (const v of valid) {
    it(v.name, () => {
      expect(issues(v.code)).to.deep.equal([]);
    });
  }

  const invalid: {name: string, code: string, expected: string}[] = [
    {name: "the name without the suffix", code: inClass(structure(SUFFIX), "h-x = 2."),
      expected: `Component "x" not found in structure`},
    {name: "the suffix is not added inside the group", code: inClass(structure(SUFFIX), "", "lcl=>h-grp-x_s = 2."),
      expected: `Component "x_s" not found in structure`},
    {name: "a component twice", code: inClass(structure("CLASS-DATA x TYPE i.\n    INCLUDE TYPE ty."), ""),
      expected: `Structure, duplicate field name "X", undefined`},
    {name: "private type of another class", code: inClass(structure("INCLUDE TYPE lcl_types=>ty_priv."), ""),
      expected: `Access to private type "TY_PRIV" is not allowed`},
    {name: "table type", code: inClass(structure("INCLUDE TYPE ty_tab."), ""),
      expected: "not structured, ty_tab"},
    {name: "unknown type", code: inClass(structure("INCLUDE TYPE ty_nope."), ""),
      expected: `Variable "H" contains unknown: TY_NOPE not found, lookup`},
    {name: "READ-ONLY, changed outside of the class", code: inClass(structure("INCLUDE TYPE ty.", " READ-ONLY"), "", "lcl=>h-x = 1."),
      expected: `"h" cannot be modified, it is readonly outside of its class`},
    {name: "INCLUDE TYPE in CONSTANTS stays an error", code: inClass(`CONSTANTS BEGIN OF h.
    INCLUDE TYPE ty.
    CONSTANTS END OF h.`, ""),
    expected: "Expected ENDCLASS"},
  ];

  for (const i of invalid) {
    it(i.name, () => {
      expect(issues(i.code)).to.deep.equal([i.expected]);
    });
  }

});
