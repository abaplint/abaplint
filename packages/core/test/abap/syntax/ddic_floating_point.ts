import {expect} from "chai";
import {runMulti} from "./_syntax_utils";

// a data element of the dictionary type FLTP is a floating point number like a field of type f

const dtel = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_DTEL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD04V>
    <ROLLNAME>ZFLTP</ROLLNAME>
    <DATATYPE>FLTP</DATATYPE>
    <LENG>000016</LENG>
    <DECIMALS>000016</DECIMALS>
   </DD04V>
  </asx:values>
 </asx:abap>
</abapGit>`;

function run(abap: string) {
  return runMulti([
    {filename: "zfltp.dtel.xml", contents: dtel},
    {filename: "zfoo.prog.abap", contents: abap},
  ]);
}

describe("syntax.ts, a dictionary floating point type is numeric", () => {

  it("ok, EXPONENT without STYLE, like f", () => {
    const issues = run(`DATA fl TYPE zfltp.
DATA f TYPE f.
DATA r TYPE string.
r = |{ fl EXPONENT = 2 }|.
r = |{ f EXPONENT = 2 }|.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("error, INSERT of a character field into a table of floating point numbers, like f", () => {
    for (const row of ["zfltp", "f"]) {
      const issues = run(`DATA tab TYPE STANDARD TABLE OF ${row} WITH EMPTY KEY.
DATA c TYPE c LENGTH 10.
INSERT c INTO TABLE tab.`);
      expect(issues.length).to.equal(1, row);
    }
  });

  it("error, functional method result of type c for a floating point parameter, like f", () => {
    for (const parameter of ["zfltp", "f"]) {
      const issues = run(`CLASS lcl DEFINITION.
  PUBLIC SECTION.
    TYPES ty_c10 TYPE c LENGTH 10.
    CLASS-METHODS text RETURNING VALUE(r) TYPE ty_c10.
    CLASS-METHODS number IMPORTING p TYPE ${parameter}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD text.
  ENDMETHOD.
  METHOD number.
  ENDMETHOD.
ENDCLASS.
START-OF-SELECTION.
  lcl=>number( lcl=>text( ) ).`);
      expect(issues.length).to.equal(1, parameter + ": " + issues.map(i => i.getMessage()).join(" | "));
    }
  });

});
