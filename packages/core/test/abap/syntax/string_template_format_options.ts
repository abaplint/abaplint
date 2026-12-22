import {expect} from "chai";
import {Config} from "../../../src/config";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {runProgram} from "./syntax";

const declarations = `
DATA i TYPE i.
DATA c TYPE c LENGTH 5.
DATA k TYPE i.
DATA f TYPE f.
DATA d TYPE d.
DATA t TYPE t.
DATA u TYPE utclong.
DATA r TYPE string.
DATA i8 TYPE int8.
DATA p TYPE p LENGTH 3 DECIMALS 2.
DATA s TYPE string.
FIELD-SYMBOLS <p> TYPE p.
`;

const valid = [
  `c WIDTH = 10 ALIGN = RIGHT PAD = 'x' CASE = UPPER`,
  `c CASE = UPPER WIDTH = 10`,
  `c CASE = UPPER ALPHA = OUT`,
  `i SIGN = LEFTPLUS ZERO = NO`,
  `i ZERO = NO WIDTH = 5`,
  `i ZERO = NO NUMBER = USER`,
  `i ZERO = NO DECIMALS = 2`,
  `i ZERO = NO XSD = YES`,
  `i WIDTH = 5 XSD = YES`,
  `f ZERO = NO STYLE = SCIENTIFIC EXPONENT = 2`,
  `d DATE = ISO WIDTH = 12`,
  `d WIDTH = 12 ALIGN = RIGHT PAD = '0' DATE = (k)`,
  `t TIME = ISO WIDTH = 12 CASE = UPPER`,
  `u TIMESTAMP = ISO WIDTH = 30`,
  `u TIMEZONE = 'UTC' WIDTH = 30 TIMESTAMP = ISO`,
  `u TIMEZONE = 'UTC' COUNTRY = 'DE '`,
  `i SIGN = (k)`,
  `i ZERO = (k)`,
  `i XSD = (k)`,
  `f STYLE = (k)`,
  `f STYLE = (k) EXPONENT = 2`,
  `c ALPHA = (k)`,
  `c WIDTH = 6 ALIGN = (-1)`,
  `c WIDTH = 6 ALIGN = (+1)`,
  `c CASE = (-1)`,
  `i SIGN = (-1) ZERO = (-1)`,
  `i SIGN = ('1')`,
  `i NUMBER = (-1)`,
  `d DATE = (-1)`,
  `t TIME = (-1)`,
  `u TIMESTAMP = (-1)`,
  `i SIGN = (cl_abap_format=>s_leftplus) ZERO = CONV i( 1 )`,
  `i STYLE = SCIENTIFIC EXPONENT = 2`,
  `i8 STYLE = SCIENTIFIC EXPONENT = 2`,
  `p STYLE = SCIENTIFIC EXPONENT = 2`,
  `<p> STYLE = SCIENTIFIC EXPONENT = 2`,
  `-5 STYLE = SCIENTIFIC EXPONENT = 2`,
  `i EXPONENT = 2 STYLE = SCIENTIFIC`,
  `i STYLE = (k) EXPONENT = 2`,
  `i + 1 EXPONENT = 2`,
  `p * 2 EXPONENT = 2`,
  `strlen( s ) EXPONENT = 2`,
  `abs( p ) EXPONENT = 2`,
  `c WIDTH = ( i ) ALIGN = (c+1(1))`,
  `c PAD = 'x' WIDTH = ( i + 1 ) ALIGN = (k)`,
];

const exponentErrors = [
  `i EXPONENT = 2`,
  `i8 EXPONENT = 2`,
  `p EXPONENT = 2`,
  `<p> EXPONENT = 2`,
  `5 EXPONENT = 2`,
  `c STYLE = SCIENTIFIC EXPONENT = 2`,
  `d STYLE = SCIENTIFIC EXPONENT = 2`,
];

// unlike runProgram, also reports statements which do not parse
async function run(abap: string, keys = ["parser_error", "check_syntax"]) {
  const reg = new Registry(Config.getDefault()).addFile(new MemoryFile("zfoobar.prog.abap", abap));
  await reg.parseAsync();
  return reg.findIssues().filter(i => keys.includes(i.getKey()));
}

const dynamic = ["ALIGN", "CASE", "SIGN", "ZERO", "XSD", "STYLE", "ALPHA", "NUMBER", "DATE", "TIME", "TIMESTAMP"];

describe("syntax.ts, string template format options", () => {
  for (const code of valid) {
    it(`ok, ${code}`, async () => {
      const issues = await run(declarations + `r = |{ ${code} }|.`);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  for (const code of exponentErrors) {
    it(`error, ${code}`, () => {
      const issues = runProgram(declarations + `r = |{ ${code} }|.`);
      expect(issues[0]?.getMessage()).to.contain("Cannot apply EXPONENT to this type");
    });
  }

  for (const option of dynamic) {
    it(`error, unknown data object in dynamic ${option}`, () => {
      const issues = runProgram(declarations + `r = |{ c ${option} = (nonexisting) }|.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain(`"nonexisting" not found`);
    });
  }

  for (const option of dynamic) {
    it(`error, blanks inside the parentheses of dynamic ${option}`, () => {
      const issues = runProgram(declarations + `r = |{ c ${option} = ( k ) }|.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("no blanks inside the parentheses");
    });
  }

  it("error, blanks inside the parentheses around a subfield", () => {
    const issues = runProgram(declarations + `r = |{ i WIDTH = 5 ALIGN = ( c+1(1) ) }|.`);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.contain("no blanks inside the parentheses");
  });

  it("data object used only in a dynamic option is not unused", async () => {
    const abap = `
DATA k TYPE i.
DATA r TYPE string.
r = |{ 1 SIGN = (k) }|.
WRITE r.`;
    const issues = await run(abap, ["parser_error", "unused_variables"]);
    expect(issues.length).to.equal(0);
  });

  it("error, option given twice", async () => {
    const issues = await run(declarations + `r = |{ i ZERO = NO ZERO = YES }|.`);
    expect(issues[0]?.getKey()).to.equal("parser_error");
  });

  it("error, STYLE with SIGN with other options in between", () => {
    const issues = runProgram(declarations + `r = |{ f ZERO = NO STYLE = ENGINEERING CASE = UPPER SIGN = RIGHT }|.`);
    expect(issues[0]?.getMessage()).to.contain("STYLE cannot be combined with SIGN");
  });
});
