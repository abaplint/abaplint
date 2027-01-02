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

describe("syntax.ts, NODES declares a work area", () => {

  it("NODES of an unknown, void, table", () => {
    expect(run(`REPORT zfp_nodes.
NODES: mkpf.
SELECT-OPTIONS s_usnam FOR mkpf-usnam.
DATA lv_date TYPE c LENGTH 6.
START-OF-SELECTION.
  lv_date = mkpf-budat(6).`)).to.deep.equal([]);
  });

  it("NODES of a known table, components are typed", () => {
    expect(runWithTable(`REPORT zfp_nodes.
NODES ztab.
DATA lv_date TYPE d.
START-OF-SELECTION.
  lv_date = ztab-budat.`)).to.deep.equal([]);
  });

  it("error, NODES of a known table, component does not exist", () => {
    expect(runWithTable(`REPORT zfp_nodes.
NODES ztab.
START-OF-SELECTION.
  WRITE ztab-nothing.`)).to.deep.equal([`Component "nothing" not found in structure`]);
  });

  it("NODES node TYPE type", () => {
    expect(runWithTable(`REPORT zfp_nodes.
NODES node TYPE ztab.
DATA lv_date TYPE d.
START-OF-SELECTION.
  lv_date = node-budat.`)).to.deep.equal([]);
  });
});
