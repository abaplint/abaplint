import {expect} from "chai";
import {runMulti, runProgram} from "./_syntax_utils";

function run(abap: string): string[] {
  return runProgram(abap).map(i => i.getMessage());
}

const ztab = `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_TABL" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <DD02V>
    <TABNAME>ZTAB</TABNAME>
    <DDLANGUAGE>E</DDLANGUAGE>
    <TABCLASS>TRANSP</TABCLASS>
   </DD02V>
   <DD03P_TABLE>
    <DD03P>
     <FIELDNAME>BUKRS</FIELDNAME>
     <KEYFLAG>X</KEYFLAG>
     <INTTYPE>C</INTTYPE>
     <INTLEN>000008</INTLEN>
     <DATATYPE>CHAR</DATATYPE>
     <LENG>000004</LENG>
    </DD03P>
    <DD03P>
     <FIELDNAME>BUDAT</FIELDNAME>
     <INTTYPE>D</INTTYPE>
     <INTLEN>000016</INTLEN>
     <DATATYPE>DATS</DATATYPE>
     <LENG>000008</LENG>
    </DD03P>
   </DD03P_TABLE>
  </asx:values>
 </asx:abap>
</abapGit>`;

function runWithTable(abap: string): string[] {
  return runMulti([
    {filename: "ztab.tabl.xml", contents: ztab},
    {filename: "zfoo.prog.abap", contents: abap}]).map(i => i.getMessage());
}

describe("syntax.ts, implicit TABLES work area of a SELECT with a table alias", () => {

  it("AS b", () => {
    expect(run(`TABLES t001.
SELECT SINGLE * FROM t001 AS b WHERE b~bukrs = '1000'.`)).to.deep.equal([]);
  });

  it("as b, lower case", () => {
    expect(run(`TABLES t001.
select single * from t001 as b where b~bukrs = '1000'.`)).to.deep.equal([]);
  });

  it("known table", () => {
    expect(runWithTable(`TABLES ztab.
SELECT SINGLE * FROM ztab AS b WHERE b~bukrs = '1000'.`)).to.deep.equal([]);
  });

  it("error, no TABLES work area", () => {
    expect(runWithTable(`SELECT SINGLE * FROM ztab AS b WHERE b~bukrs = '1000'.`))
      .to.deep.equal(["Target variable ztab not found in scope"]);
  });
});
