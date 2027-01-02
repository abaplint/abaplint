import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const setup = `
TYPES sorted_generic TYPE SORTED TABLE OF i.
DATA: BEGIN OF struc, a TYPE c LENGTH 1, i TYPE i, END OF struc.
DATA txt TYPE c LENGTH 3.
DATA ints TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
`;

function run(abap: string): string[] {
  return runProgram(setup + abap).map(i => i.getMessage());
}

const form = (typing: string, body: string) => `
FORM foo USING q ${typing}.
  ${body}
ENDFORM.`;

const method = (typing: string, body: string) => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-METHODS foo IMPORTING q ${typing}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD foo.
    ${body}
  ENDMETHOD.
ENDCLASS.`;

const fieldSymbol = (typing: string, body: string) => `
FORM foo.
  FIELD-SYMBOLS <g> ${typing}.
  ${body.replace(/\bq\b/g, "<g>")}
ENDFORM.`;

const sources = {"FORM parameter": form, "method parameter": method, "field symbol": fieldSymbol};

const elementary = ["c", "n", "x", "p", "clike", "csequence", "xsequence", "simple", "numeric", "decfloat"];
const tables = ["table", "ANY TABLE", "INDEX TABLE", "STANDARD TABLE", "SORTED TABLE", "HASHED TABLE", "sorted_generic"];

describe("syntax, FIELD-SYMBOLS LIKE something of a generic type", () => {
  for (const [name, build] of Object.entries(sources)) {
    for (const type of [...elementary, ...tables]) {
      it(`ok, LIKE a ${name} TYPE ${type}, and LIKE the field symbol`, () => {
        expect(run(build("TYPE " + type, `FIELD-SYMBOLS <copy> LIKE q.
  FIELD-SYMBOLS <again> LIKE <copy>.
  ASSIGN q TO <again>.`))).to.deep.equal([]);
      });

      it(`error, DATA LIKE a ${name} TYPE ${type}`, () => {
        expect(run(build("TYPE " + type, "DATA copy LIKE q."))[0]).to.contain("DATA definition cannot be generic");
      });

      it(`error, DATA LIKE a field symbol LIKE a ${name} TYPE ${type}`, () => {
        expect(run(build("TYPE " + type, `FIELD-SYMBOLS <copy> LIKE q.
  DATA copy LIKE <copy>.`))[0]).to.contain("DATA definition cannot be generic");
      });
    }

    for (const type of ["any", "data"]) {
      it(`error, LIKE a ${name} TYPE ${type}`, () => {
        expect(run(build("TYPE " + type, "FIELD-SYMBOLS <copy> LIKE q.")))
          .to.deep.equal(["FIELD-SYMBOLS cannot be LIKE a generic type, <copy>"]);
      });
    }

    it(`error, LIKE LINE OF a ${name} TYPE STANDARD TABLE`, () => {
      expect(run(build("TYPE STANDARD TABLE", "FIELD-SYMBOLS <copy> LIKE LINE OF q.")))
        .to.deep.equal(["FIELD-SYMBOLS cannot be LIKE a generic type, <copy>"]);
    });
  }

  it("error, LIKE a FORM parameter without a type", () => {
    expect(run(form("", "FIELD-SYMBOLS <copy> LIKE q.")))
      .to.deep.equal(["FIELD-SYMBOLS cannot be LIKE a generic type, <copy>"]);
  });

  it("ok, the length is taken from what is assigned", () => {
    expect(run(form("TYPE c", `FIELD-SYMBOLS <copy> LIKE q.
  ASSIGN txt TO <copy>.
  txt = <copy>+1(2).`))).to.deep.equal([]);
  });

  // the field symbol behaves as one with the same generic type behind TYPE
  for (const typing of ["TYPE c", "LIKE q"]) {
    it(`error, structure assigned to a field symbol ${typing}`, () => {
      expect(run(form("TYPE c", `FIELD-SYMBOLS <copy> ${typing}.
  ASSIGN struc TO <copy>.`)))
        .to.deep.equal([`A structure does not fit the generic elementary typing of field symbol "<copy>"`]);
    });
  }

  it("ok, table statements", () => {
    expect(run(form("TYPE STANDARD TABLE", `FIELD-SYMBOLS <copy> LIKE q.
  ASSIGN ints TO <copy>.
  SORT <copy>.
  READ TABLE <copy> INDEX 1 TRANSPORTING NO FIELDS.`))).to.deep.equal([]);
  });

  it("error, the table kind is kept", () => {
    expect(run(form("TYPE SORTED TABLE", `FIELD-SYMBOLS <copy> LIKE q.
  SORT <copy>.`)).length).to.equal(1);
    expect(run(form("TYPE HASHED TABLE", `FIELD-SYMBOLS <copy> LIKE q.
  READ TABLE <copy> INDEX 1 TRANSPORTING NO FIELDS.`)).length).to.equal(1);
  });
});
