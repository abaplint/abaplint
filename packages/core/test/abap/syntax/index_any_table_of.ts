import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES: BEGIN OF ty,
         a TYPE i,
         b TYPE c LENGTH 2,
       END OF ty.
TYPES index_generic TYPE INDEX TABLE OF ty.
TYPES any_generic TYPE ANY TABLE OF ty.
TYPES index_key TYPE INDEX TABLE OF ty WITH KEY a.
TYPES any_key TYPE ANY TABLE OF ty WITH KEY a.
TYPES index_k TYPE INDEX TABLE OF ty WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES any_k TYPE ANY TABLE OF ty WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES std_generic TYPE STANDARD TABLE OF ty.
TYPES sorted_generic TYPE SORTED TABLE OF ty.
TYPES hashed_generic TYPE HASHED TABLE OF ty.
TYPES std_empty TYPE STANDARD TABLE OF ty WITH EMPTY KEY.
TYPES std_default TYPE STANDARD TABLE OF ty WITH DEFAULT KEY.
TYPES std_a TYPE STANDARD TABLE OF ty WITH NON-UNIQUE KEY a.
TYPES std_k TYPE STANDARD TABLE OF ty WITH EMPTY KEY WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES sorted_a TYPE SORTED TABLE OF ty WITH NON-UNIQUE KEY a.
TYPES sorted_k TYPE SORTED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES hashed_a TYPE HASHED TABLE OF ty WITH UNIQUE KEY a.
TYPES hashed_k TYPE HASHED TABLE OF ty WITH UNIQUE KEY a WITH NON-UNIQUE SORTED KEY k COMPONENTS b.
TYPES other_row TYPE STANDARD TABLE OF i WITH EMPTY KEY.
`;

const standard = ["std_empty", "std_default", "std_a", "std_k"];
const sorted = ["sorted_a", "sorted_k"];
const hashed = ["hashed_a", "hashed_k"];
const generic = ["index_generic", "any_generic", "index_key", "any_key", "index_k", "any_k", "std_generic", "sorted_generic"];
const all = [...standard, ...sorted, ...hashed, ...generic, "hashed_generic", "other_row"];

const formals: {[type: string]: string[]} = {
  "index_generic": [...standard, ...sorted, ...generic],
  "any_generic": [...standard, ...sorted, ...hashed, ...generic, "hashed_generic"],
  "index_k": ["std_k", "sorted_k", ...generic],
  "any_k": ["std_k", "sorted_k", "hashed_k", ...generic, "hashed_generic"],
  "INDEX TABLE": [...standard, ...sorted, ...generic, "other_row"],
  "HASHED TABLE": [...hashed, "hashed_generic", "any_generic", "any_key", "any_k"],
};

const PERFORM = "PERFORM parameter type not compatible, p";
const METHOD = "Method parameter type not compatible";
const INDEX = "Explicit or implicit index operations cannot be used on tables with types \"HASHED TABLE\" or \"ANY TABLE\"";

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

function perform(actual: string, formal: string): string {
  return `FIELD-SYMBOLS <fs> TYPE ${actual}.
PERFORM foo USING <fs>.
FORM foo USING p TYPE ${formal}.
ENDFORM.`;
}

function method(actual: string, formal: string): string {
  return `CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS run IMPORTING p TYPE ${formal}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
FIELD-SYMBOLS <fs> TYPE ${actual}.
START-OF-SELECTION.
  lcl=>run( <fs> ).`;
}

function form(type: string, statement: string): string {
  return `DATA wa TYPE ty.
DATA d TYPE std_empty.
DATA i TYPE i.
FORM foo CHANGING p TYPE ${type}.
  ${statement}
ENDFORM.`;
}

describe("syntax, INDEX TABLE OF and ANY TABLE OF with a row type", () => {
  for (const [formal, fits] of Object.entries(formals)) {
    for (const actual of all) {
      const ok = fits.includes(actual);
      it(`${ok ? "ok" : "error"}, ${actual} for ${formal}`, () => {
        expect(run(perform(actual, formal)), "PERFORM").to.deep.equal(ok ? [] : [PERFORM]);
        expect(run(method(actual, formal)), "method").to.deep.equal(ok ? [] : [METHOD]);
      });
    }
  }

  it("ok, a key of the formal type", () => {
    for (const formal of ["index_key", "any_key"]) {
      for (const actual of ["std_a", "sorted_a", "sorted_k", ...generic]) {
        expect(run(perform(actual, formal)), `${actual} for ${formal}`).to.deep.equal([]);
      }
    }
  });

  it("error, the empty key for a formal type with a key", () => {
    expect(run(perform("std_empty", "index_key"))).to.deep.equal([PERFORM]);
    expect(run(perform("hashed_a", "index_key"))).to.deep.equal([PERFORM]);
  });

  it("ok, data objects as actual parameters", () => {
    expect(run(`DATA d TYPE std_empty.
DATA h TYPE hashed_a.
PERFORM foo USING d.
PERFORM bar USING d.
PERFORM bar USING h.
FORM foo USING p TYPE index_generic.
  READ TABLE p TRANSPORTING NO FIELDS INDEX 1.
  SORT p.
ENDFORM.
FORM bar USING p TYPE any_generic.
ENDFORM.`)).to.deep.equal([]);
  });

  // possible for both types
  for (const statement of [
    "SORT p.",
    "SORT p BY a.",
    "READ TABLE p INTO wa WITH KEY a = 1.",
    "READ TABLE p INTO wa WITH TABLE KEY a = 1.",
    "INSERT wa INTO TABLE p.",
    "DELETE p WHERE a = 1.",
    "DELETE TABLE p FROM wa.",
    "MODIFY TABLE p FROM wa.",
    "COLLECT wa INTO p.",
    "LOOP AT p INTO wa WHERE a = 1. ENDLOOP.",
    "LOOP AT p ASSIGNING FIELD-SYMBOL(<l>). <l>-a = 1. ENDLOOP.",
    "i = p[ a = 1 ]-a.",
    "i = lines( p ).",
    "d = p.",
    "p = d.",
    "p = VALUE #( ( a = 1 ) ).",
    "d = VALUE #( FOR w IN p ( w ) ).",
    "d = CORRESPONDING #( p ).",
    "DATA q LIKE LINE OF p.\nq-a = 1.",
    "DATA q TYPE LINE OF any_generic.\nq-a = 1.",
    "FIELD-SYMBOLS <l> LIKE p.",
  ]) {
    it(`ok, ${statement}`, () => {
      expect(run(form("index_generic", statement))).to.deep.equal([]);
      expect(run(form("any_generic", statement))).to.deep.equal([]);
    });
  }

  // index operations
  for (const statement of [
    "READ TABLE p INTO wa INDEX 1.",
    "READ TABLE p TRANSPORTING NO FIELDS INDEX 1.",
    "APPEND wa TO p.",
    "APPEND INITIAL LINE TO p.",
    "INSERT wa INTO p INDEX 1.",
  ]) {
    it(`index operation, ${statement}`, () => {
      expect(run(form("index_generic", statement))).to.deep.equal([]);
      expect(run(form("any_generic", statement))).to.deep.equal([INDEX]);
    });
  }

  it("error, the components of the row type are known", () => {
    for (const type of ["index_generic", "any_generic"]) {
      expect(run(form(type, "SORT p BY nope.")).length).to.equal(1);
      expect(run(form(type, "LOOP AT p ASSIGNING FIELD-SYMBOL(<l>). <l>-nope = 1. ENDLOOP.")).length).to.equal(1);
    }
  });

  const cannot = (what: string) => what + " definition cannot be generic, ";
  const declarations: [string, string][] = [
    ["DATA x1 TYPE $.", cannot("DATA") + "x1"],
    ["DATA x1 TYPE REF TO $.", cannot("DATA") + "x1"],
    ["DATA: BEGIN OF s, comp TYPE $, END OF s.", cannot("DATA") + "comp"],
    ["TYPES: BEGIN OF s, comp TYPE $, END OF s.", cannot("TYPES") + "comp"],
    ["TYPES x1 TYPE REF TO $.", cannot("TYPES") + "x1"],
    ["FORM foo.\nSTATICS x1 TYPE $.\nENDFORM.", cannot("STATICS") + "x1"],
    ["FORM foo USING q TYPE $.\nDATA x1 LIKE q.\nENDFORM.", cannot("DATA") + "x1"],
    ["CLASS lcl DEFINITION.\nPUBLIC SECTION.\nDATA x1 TYPE $.\nENDCLASS.", cannot("DATA") + "x1"],
  ];
  for (const [abap, message] of declarations) {
    it(`error, the type is generic, ${abap.replace(/\n/g, " ")}`, () => {
      for (const type of ["index_generic", "any_generic", "index_key", "any_key"]) {
        expect(run(abap.replace("$", type)), type).to.deep.equal([message]);
      }
    });
  }

  it("error, the generic type is given in the declaration", () => {
    expect(run("DATA x1 TYPE INDEX TABLE OF ty.")).to.deep.equal([cannot("DATA") + "x1"]);
    expect(run("DATA wa TYPE ty.\nDATA x1 LIKE ANY TABLE OF wa.")).to.deep.equal([cannot("DATA") + "x1"]);
  });

  it("ok, LIKE and REF TO as the row", () => {
    expect(run(`DATA wa TYPE ty.
DATA d TYPE std_empty.
DATA r TYPE STANDARD TABLE OF REF TO data WITH EMPTY KEY.
TYPES like_index LIKE INDEX TABLE OF wa.
TYPES like_any LIKE ANY TABLE OF wa.
TYPES ref_index TYPE INDEX TABLE OF REF TO data.
TYPES ref_any TYPE ANY TABLE OF REF TO data.
PERFORM foo USING d d r r.
FORM foo USING p1 TYPE like_index p2 TYPE like_any p3 TYPE ref_index p4 TYPE ref_any.
  SORT p1 BY a.
  SORT p2 BY a.
ENDFORM.`)).to.deep.equal([]);
  });

  it("ok, a void row type", () => {
    expect(run(`TYPES void_index TYPE INDEX TABLE OF void_type.
DATA d TYPE std_empty.
PERFORM foo USING d.
FORM foo USING p TYPE void_index.
  READ TABLE p TRANSPORTING NO FIELDS INDEX 1.
ENDFORM.`)).to.deep.equal([]);
  });
});
