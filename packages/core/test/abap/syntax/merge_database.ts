import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

function run(statement: string): string[] {
  const abap = `
TYPES: BEGIN OF ty_row,
         kf TYPE c LENGTH 3,
       END OF ty_row.
DATA itab TYPE STANDARD TABLE OF ty_row WITH DEFAULT KEY.
DATA name TYPE c LENGTH 3.
${statement}`;
  return runProgram(abap, undefined, undefined, "^(Z|Y|LCL_|TY_|LIF_)").map(i => i.getMessage());
}

describe("syntax.ts, MERGE", () => {

  const tail = "ON a~kf = b~kf WHEN MATCHED THEN DELETE";
  const positions = [
    "MERGE ($NAME).",
    "MERGE INTO target AS a USING source AS b ON a~kf = @$NAME WHEN MATCHED THEN DELETE.",
    "MERGE INTO target AS a USING source AS b ON a~kf = b~kf WHEN MATCHED AND a~c1 = @$NAME THEN DELETE.",
    "MERGE INTO target AS a USING source AS b ON a~kf = b~kf WHEN MATCHED THEN UPDATE SET c1 = @$NAME.",
    "MERGE INTO target AS a USING source AS b ON a~kf = b~kf WHEN MATCHED THEN UPDATE SET c1 = concat( b~c1, @$NAME ).",
    "MERGE INTO target AS a USING source AS b ON a~kf = b~kf WHEN NOT MATCHED THEN INSERT ( c1, c2 ) VALUES ( b~c1, @$NAME ).",
    `MERGE INTO target AS a USING ( SELECT * FROM source WHERE kf = @$NAME ) AS b ${tail}.`,
    `MERGE INTO target AS a USING ( SELECT * FROM source WHERE ($NAME) ) AS b ${tail}.`,
    `MERGE INTO target AS a USING source AS b ${tail} OPTIONS USING CLIENT @$NAME.`,
  ];
  for (const position of positions) {
    it("fine: " + position, () => {
      expect(run(position.replace("$NAME", "name"))).to.deep.equal([]);
    });

    it("unknown, reported once: " + position, () => {
      expect(run(position.replace("$NAME", "nope"))).to.deep.equal([`"nope" not found, findTop`]);
    });
  }

  it("the internal table", () => {
    expect(run(`MERGE INTO target AS a USING @itab AS b ${tail}.`)).to.deep.equal([]);
    expect(run(`MERGE INTO target AS a USING @nope AS b ${tail}.`)).to.deep.equal([`"nope" not found, MERGE`]);
  });

  it("unknown database tables", () => {
    const message = (name: string) => `Database table or view "${name}" not found`;
    expect(run(`MERGE INTO ztarget AS a USING source AS b ${tail}.`)).to.deep.equal([message("ztarget")]);
    expect(run(`MERGE INTO target AS a USING zsource AS b ${tail}.`)).to.deep.equal([message("zsource")]);
    expect(run(`MERGE INTO target AS a USING ( SELECT * FROM zsource ) AS b ${tail}.`)).to.deep.equal([message("zsource")]);
  });

});
