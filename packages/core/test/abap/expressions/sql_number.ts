import {expect} from "chai";
import {parse} from "../_utils";
import {Config} from "../../../src/config";
import {Constant, Integer, SQLFieldName} from "../../../src/abap/2_statements/expressions";
import {Unknown} from "../../../src/abap/2_statements/statements/_statement";

/** the columns and the numbers of the first statement, in source order */
function find(abap: string): {columns: string[], numbers: string[]} {
  const statement = parse(abap, Config.getDefault()).getStatements()[0];
  expect(statement.get()).to.not.be.instanceof(Unknown, abap);
  return {
    columns: statement.findAllExpressions(SQLFieldName).map(e => e.concatTokens()),
    numbers: statement.findAllExpressions(Constant)
      .filter(e => e.findDirectExpression(Integer) !== undefined)
      .map(e => e.concatTokens()),
  };
}

describe("ABAP SQL, a number is a constant and not a column", () => {

  const list: {sql: string, columns: string[], numbers: string[]}[] = [
    {sql: "5 AS q", columns: [], numbers: ["5"]},
    {sql: "n, 5 AS q", columns: ["n"], numbers: ["5"]},
    {sql: "( 5 ) AS q, n", columns: ["n"], numbers: ["5"]},
    {sql: "n,( 5 ) AS q", columns: ["n"], numbers: ["5"]},
    {sql: "n - 1 - 2 AS p", columns: ["n"], numbers: ["1", "2"]},
    {sql: "n * 2 AS p", columns: ["n"], numbers: ["2"]},
    {sql: "1 + n AS p", columns: ["n"], numbers: ["1"]},
    {sql: "( n + 1 ) * 2 AS p", columns: ["n"], numbers: ["1", "2"]},
    {sql: "abs( n - 1 ) AS p", columns: ["n"], numbers: ["1"]},
    {sql: "SUM( n + 1 ) AS p", columns: ["n"], numbers: ["1"]},
    {sql: "MAX( 1 ) AS p", columns: [], numbers: ["1"]},
    {sql: "CASE 1 WHEN 2 THEN 3 ELSE 4 END AS p", columns: [], numbers: ["1", "2", "3", "4"]},
    {sql: "CASE n WHEN 1 THEN 2 + 3 ELSE m END AS p", columns: ["n", "m"], numbers: ["1", "2", "3"]},
    {sql: "CASE WHEN 1 + n > 2 THEN n END AS p", columns: ["n", "n"], numbers: ["1", "2"]},
    // the name of a column can start with a digit
    {sql: "1st, 2_n + 3 AS p, ztab~4th", columns: ["1st", "2_n", "ztab~4th"], numbers: ["3"]},
    {sql: "/foo/bar, /foo/1 + 3 AS p, ztab~/foo/2", columns: ["/foo/bar", "/foo/1", "ztab~/foo/2"], numbers: ["3"]},
  ];
  for (const {sql, columns, numbers} of list) {
    it(`SELECT ${sql}`, () => {
      expect(find(`SELECT ${sql} FROM ztab INTO TABLE @tab.`)).to.deep.equal({columns, numbers});
    });
  }

  const conditions: {sql: string, columns: string[], numbers: string[]}[] = [
    {sql: "n = 1", columns: ["n"], numbers: ["1"]},
    {sql: "n - 1 - 2 > 5", columns: ["n"], numbers: ["1", "2", "5"]},
    {sql: "1 + n > 5", columns: ["n"], numbers: ["1", "5"]},
    {sql: "n + -1 > 5", columns: ["n"], numbers: ["-1", "5"]},
    {sql: "-1 + n > 5", columns: ["n"], numbers: ["-1", "5"]},
    {sql: "1 = 1", columns: [], numbers: ["1", "1"]},
    {sql: "5 IN ( 1, 2 )", columns: [], numbers: ["5", "1", "2"]},
    {sql: "5 BETWEEN 1 AND 9", columns: [], numbers: ["5", "1", "9"]},
    {sql: "5 IS NOT NULL", columns: [], numbers: ["5"]},
    {sql: "1st + 2 > 5", columns: ["1st"], numbers: ["2", "5"]},
  ];
  for (const {sql, columns, numbers} of conditions) {
    it(`WHERE ${sql}`, () => {
      expect(find(`DELETE FROM ztab WHERE ${sql}.`)).to.deep.equal({columns, numbers});
      expect(find(`SELECT * FROM ztab WHERE ${sql} INTO TABLE @tab.`)).to.deep.equal({columns, numbers});
    });
  }

  it("ORDER BY and GROUP BY", () => {
    expect(find("SELECT n FROM ztab ORDER BY 1 DESCENDING, n INTO TABLE @tab.")).to.deep.equal({columns: ["n", "n"], numbers: ["1"]});
    expect(find("SELECT n + 1 AS p FROM ztab GROUP BY n + 1 INTO TABLE @tab.")).to.deep.equal({columns: ["n", "n"], numbers: ["1", "1"]});
  });

  it("text in a calculation is still an error", () => {
    const statement = parse("SELECT n FROM ztab WHERE n + '1' > 5 INTO TABLE @tab.", Config.getDefault()).getStatements()[0];
    expect(statement.get()).to.be.instanceof(Unknown);
  });

  it("a number cannot be changed by UPDATE", () => {
    const statement = parse("UPDATE ztab SET 1 = 1.", Config.getDefault()).getStatements()[0];
    expect(statement.get()).to.be.instanceof(Unknown);
  });
});
