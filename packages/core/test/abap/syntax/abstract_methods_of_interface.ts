import {expect} from "chai";
import {runMulti, runProgram} from "./_syntax_utils";

describe("syntax.ts, the names behind ABSTRACT METHODS and FINAL METHODS of INTERFACES", () => {
  const abap = (interfaces: string) => `
INTERFACE lif_a.
  METHODS m.
ENDINTERFACE.
INTERFACE lif_b.
  METHODS b.
  DATA v TYPE i.
  EVENTS ev.
  TYPES ty TYPE i.
ENDINTERFACE.
INTERFACE lif_c.
  INTERFACES lif_a.
  ALIASES cm FOR lif_a~m.
ENDINTERFACE.
INTERFACE lif_d.
  INTERFACES lif_c.
  ALIASES dm FOR lif_c~cm.
ENDINTERFACE.
INTERFACE lif_g.
  INTERFACES lif_d.
ENDINTERFACE.
CLASS lcl DEFINITION ABSTRACT.
  PUBLIC SECTION.
    ${interfaces}
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.`;

  const valid = [
    ["lif_a", "m"],
    ["lif_a", "M"],
    ["lif_c", "cm"],
    ["lif_c", "lif_a~m"],
    ["lif_d", "dm"],
    ["lif_d", "lif_c~cm"],
    ["lif_d", "lif_a~m"],
    ["lif_g", "lif_a~m"],
    ["lif_g", "lif_c~cm"],
    ["lif_g", "lif_d~dm"],
  ];

  const invalid = [
    ["lif_a", "nope"],
    ["lif_a", "m nope", "nope"],
    ["lif_a", "lif_a~m"],
    ["lif_a", "lif_b~b"],
    ["lif_b", "v"],
    ["lif_b", "ev"],
    ["lif_b", "ty"],
    ["lif_c", "m"],
    ["lif_c", "lif_c~cm"],
    ["lif_c", "lif_c~m"],
    ["lif_d", "cm"],
    ["lif_d", "m"],
    ["lif_d", "lif_d~dm"],
    ["lif_g", "dm"],
  ];

  for (const addition of ["ABSTRACT", "FINAL"]) {
    for (const [intf, names] of valid) {
      const statement = `INTERFACES ${intf} ${addition} METHODS ${names}.`;
      it("ok, " + statement, () => {
        expect(runProgram(abap(statement)).map(i => i.getMessage())).to.deep.equal([]);
      });
    }

    for (const [intf, names, reported] of invalid) {
      const statement = `INTERFACES ${intf} ${addition} METHODS ${names}.`;
      it("error, " + statement, () => {
        expect(runProgram(abap(statement)).map(i => i.getMessage())).to.deep.equal([
          `Method "${reported ?? names}" not found in interface "${intf}"`]);
      });
    }
  }

  it("error, an alias declared in the class", () => {
    const issues = runProgram(abap("INTERFACES lif_a ABSTRACT METHODS am.\n    ALIASES am FOR lif_a~m."));
    expect(issues.map(i => i.getMessage())).to.deep.equal([`Method "am" not found in interface "lif_a"`]);
  });

  it("ok, chained", () => {
    const issues = runProgram(abap("INTERFACES: lif_c ABSTRACT METHODS cm, lif_b ABSTRACT METHODS b."));
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, the interface or an interface it includes is void", () => {
    const issues = runMulti([
      {filename: "zif_c.intf.abap", contents: `INTERFACE zif_c PUBLIC.
  INTERFACES if_void.
  ALIASES cm FOR if_void~m.
ENDINTERFACE.`},
      {filename: "zcl_foo.clas.abap", contents: `CLASS zcl_foo DEFINITION PUBLIC ABSTRACT.
  PUBLIC SECTION.
    INTERFACES zif_c ABSTRACT METHODS cm if_void~n.
    INTERFACES if_other ABSTRACT METHODS o.
ENDCLASS.
CLASS zcl_foo IMPLEMENTATION.
ENDCLASS.`}]);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });
});
