import {expect} from "chai";
import * as Basic from "../../../src/abap/types/basic";
import {Registry} from "../../../src/registry";
import {SyntaxLogic} from "../../../src/abap/5_syntax/syntax";
import {ABAPObject} from "../../../src/objects/_abap_object";
import {Position} from "../../../src/position";
import {MemoryFile} from "../../../src/files/memory_file";
import {AbstractType} from "../../../src/abap/types/basic/_abstract_type";
import {runProgram} from "./_syntax_utils";

function typeOf(abap: string, name: string): AbstractType | undefined {
  const filename = "zfoobar.prog.abap";
  const reg = new Registry().addFile(new MemoryFile(filename, abap)).parse();
  const result = new SyntaxLogic(reg, reg.getFirstObject() as ABAPObject).run();
  expect(result.issues.map(i => i.getMessage())).to.deep.equal([]);
  return result.spaghetti.lookupPosition(new Position(1, 1), filename)?.findVariable(name)?.getType();
}

// In a LOOP over the extract dataset "sum(field)" is the total of the field and "cnt(field)" the number of
// different values, see the obsolete "sum( )" and "cnt( )",
// https://help.sap.com/doc/abapdocu_752_index_htm/7.52/en-US/abapsum_extract.htm
// https://help.sap.com/doc/abapdocu_752_index_htm/7.52/en-US/abapcnt.htm
describe("syntax.ts, sum(field) and cnt(field) of the extract dataset", () => {
  const extract = `
FIELD-GROUPS header.
DATA: group_key TYPE c LENGTH 8,
      net_value TYPE p LENGTH 8 DECIMALS 2.
INSERT group_key net_value INTO header.
EXTRACT header.
SORT BY group_key.`;

  it("ok, sum(field) in AT END OF", () => {
    const issues = runProgram(extract + `
LOOP.
  AT END OF group_key.
    WRITE / SUM(net_value).
  ENDAT.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, sum(field) in AT LAST, lower case, assigned to a field", () => {
    const issues = runProgram(extract + `
DATA total LIKE net_value.
LOOP.
  AT LAST.
    total = sum(net_value).
  ENDAT.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, sum(field) in the LOOP, nested in IF", () => {
    const issues = runProgram(extract + `
LOOP.
  IF sum(net_value) > 0.
    WRITE / 'positive'.
  ENDIF.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, a data object named sum, its substring outside of the LOOP", () => {
    const issues = runProgram(`
DATA sum TYPE c LENGTH 10.
DATA len TYPE i VALUE 2.
WRITE / sum(len).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("error, sum(field) outside of the LOOP", () => {
    const issues = runProgram(extract + `
WRITE / SUM(net_value).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"SUM" not found, findTop`]);
  });

  it("error, sum(field) in a LOOP over an internal table", () => {
    const issues = runProgram(`
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA row TYPE i.
LOOP AT tab INTO row.
  WRITE / SUM(row).
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"SUM" not found, findTop`]);
  });

  it("error, sum(field) in the LOOP, the field does not exist", () => {
    const issues = runProgram(extract + `
LOOP.
  AT END OF group_key.
    WRITE / SUM(gross_value).
  ENDAT.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"gross_value" not found, findTop`]);
  });

  it("error, sum with a number in the LOOP is a substring, no data object named sum", () => {
    const issues = runProgram(extract + `
LOOP.
  WRITE / SUM(3).
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"SUM" not found, findTop`]);
  });

  it("error, sum with an offset in the LOOP is a substring, no data object named sum", () => {
    const issues = runProgram(extract + `
LOOP.
  WRITE / SUM+1(net_value).
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"SUM" not found, findTop`]);
  });

  it("ok, sum(field) has the type of the field", () => {
    const type = typeOf(extract + `
LOOP.
  AT LAST.
    DATA(total) = sum(net_value).
  ENDAT.
ENDLOOP.`, "total");
    expect(type).to.be.instanceof(Basic.PackedType);
    expect((type as Basic.PackedType).getLength()).to.equal(8);
    expect((type as Basic.PackedType).getDecimals()).to.equal(2);
  });

  it("ok, cnt(field) in AT END OF and AT LAST", () => {
    const issues = runProgram(extract + `
LOOP.
  AT END OF group_key.
    WRITE / CNT(group_key).
  ENDAT.
  AT LAST.
    WRITE / cnt(group_key).
  ENDAT.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("ok, cnt(field) has type i", () => {
    const type = typeOf(extract + `
LOOP.
  AT LAST.
    DATA(count) = cnt(group_key).
  ENDAT.
ENDLOOP.`, "count");
    expect(type).to.be.instanceof(Basic.IntegerType);
  });

  it("ok, a data object named cnt, its substring outside of the LOOP", () => {
    const issues = runProgram(`
DATA cnt TYPE c LENGTH 10.
DATA len TYPE i VALUE 2.
WRITE / cnt(len).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([]);
  });

  it("error, cnt(field) outside of the LOOP", () => {
    const issues = runProgram(extract + `
WRITE / CNT(group_key).`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"CNT" not found, findTop`]);
  });

  it("error, cnt(field) in a LOOP over an internal table", () => {
    const issues = runProgram(`
DATA tab TYPE STANDARD TABLE OF i WITH DEFAULT KEY.
DATA row TYPE i.
LOOP AT tab INTO row.
  WRITE / CNT(row).
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"CNT" not found, findTop`]);
  });

  it("error, cnt(field) in the LOOP, the field does not exist", () => {
    const issues = runProgram(extract + `
LOOP.
  AT END OF group_key.
    WRITE / CNT(region_key).
  ENDAT.
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"region_key" not found, findTop`]);
  });

  it("error, cnt with an offset in the LOOP is a substring, no data object named cnt", () => {
    const issues = runProgram(extract + `
LOOP.
  WRITE / CNT+1(group_key).
ENDLOOP.`);
    expect(issues.map(i => i.getMessage())).to.deep.equal([`"CNT" not found, findTop`]);
  });
});
