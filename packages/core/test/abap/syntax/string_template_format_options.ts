import {expect} from "chai";
import {Config} from "../../../src/config";
import {MemoryFile} from "../../../src/files/memory_file";
import {Registry} from "../../../src/registry";
import {runProgram} from "./_syntax_utils";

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
DATA n TYPE n LENGTH 5.
DATA x TYPE x LENGTH 2.
DATA df TYPE decfloat34.
DATA ts TYPE p LENGTH 8 DECIMALS 0.
DATA tl TYPE p LENGTH 11 DECIMALS 7.
FIELD-SYMBOLS <data> TYPE data.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
FIELD-SYMBOLS <clike> TYPE clike.
FIELD-SYMBOLS <numeric> TYPE numeric.
FIELD-SYMBOLS <decfloat> TYPE decfloat.
FIELD-SYMBOLS <n> TYPE n.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
DATA e TYPE en.
DATA v TYPE zvoided_type.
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
  `i SIGN = LEFTPLUS`,
  `5 SIGN = RIGHT`,
  `i + 1 SIGN = RIGHT`,
  `strlen( s ) ZERO = NO`,
  `<numeric> SIGN = LEFT ZERO = NO`,
  `<p> ZERO = NO`,
  `<decfloat> SIGN = LEFT`,
  `<numeric> DECIMALS = 2`,
  `u DECIMALS = 2`,
  `<numeric> STYLE = SCIENTIFIC`,
  `<numeric> STYLE = SCIENTIFIC EXPONENT = 2`,
  `<decfloat> EXPONENT = 2`,
  `df EXPONENT = 2`,
  `ts TIMESTAMP = ISO`,
  `tl TIMEZONE = 'UTC'`,
  `<p> TIMESTAMP = ISO`,
  `c WIDTH = 9 ALPHA = OUT`,
  `c WIDTH = 9 CASE = UPPER ALPHA = OUT`,
  `- i EXPONENT = 2`,
];

// the options which depend on the type of the operand
const allOptions: {[name: string]: string} = {
  "SIGN": "LEFT",
  "ZERO": "NO",
  "STYLE": "SIMPLE",
  "NUMBER": "RAW",
  "CURRENCY": "'EUR'",
  "DECIMALS": "2",
  "COUNTRY": "'DE '",
  "DATE": "RAW",
  "TIME": "RAW",
  "TIMESTAMP": "SPACE",
  "TIMEZONE": "'UTC'",
};
const numberOptions = ["SIGN", "ZERO", "STYLE", "NUMBER", "CURRENCY", "DECIMALS", "COUNTRY"];
// operands and exactly the options which they take
const operands: {takes: string[], codes: string[]}[] = [
  {takes: [], codes: ["c", "n", "s", "x", "e", "'5'", "<data>", "<any>", "<simple>", "<clike>", "<n>", "d+0(4)",
    "to_upper( s )", "s && c", "x BIT-AND x"]},
  {takes: ["COUNTRY", "DATE"], codes: ["d", "sy-datum", "CONV d( s )", "COND #( WHEN i = 1 THEN d )"]},
  {takes: ["COUNTRY", "TIME"], codes: ["t", "sy-uzeit"]},
  {takes: ["COUNTRY", "DECIMALS", "TIMESTAMP", "TIMEZONE"], codes: ["u", "utclong_current( )"]},
  {takes: numberOptions, codes: ["i", "i8", "f", "df", "p", "<decfloat>", "5", "i + 1", "d + 1", "t - 1", "ts + 1", "- ts",
    "abs( ts )", "strlen( s )"]},
  {takes: [...numberOptions, "TIMESTAMP", "TIMEZONE"], codes: ["ts", "tl", "<numeric>", "<p>"]},
  {takes: Object.keys(allOptions), codes: ["v"]},
];

// an option on an operand type it does not take
const typeErrors: [string, string][] = [
  [`c SIGN = LEFTPLUS`, "SIGN"],
  [`s ZERO = NO`, "ZERO"],
  [`d SIGN = RIGHT`, "SIGN"],
  [`x ZERO = YES`, "ZERO"],
  [`u SIGN = LEFT`, "SIGN"],
  [`'5' SIGN = LEFT`, "SIGN"],
  [`<data> SIGN = LEFT`, "SIGN"],
  [`<simple> ZERO = NO`, "ZERO"],
  [`<clike> SIGN = LEFT`, "SIGN"],
  [`n ZERO = NO`, "ZERO"],
  [`c DECIMALS = 2`, "DECIMALS"],
  [`s DECIMALS = 2`, "DECIMALS"],
  [`d DECIMALS = 2`, "DECIMALS"],
  [`x DECIMALS = 2`, "DECIMALS"],
  [`'5' DECIMALS = 2`, "DECIMALS"],
  [`<data> DECIMALS = 2`, "DECIMALS"],
  [`<clike> DECIMALS = 2`, "DECIMALS"],
  [`n DECIMALS = 2`, "DECIMALS"],
  [`<n> DECIMALS = 2`, "DECIMALS"],
  [`to_upper( s ) DECIMALS = 2`, "DECIMALS"],
  [`c STYLE = SIMPLE`, "STYLE"],
  [`<data> STYLE = SCIENTIFIC`, "STYLE"],
  [`u STYLE = SIMPLE`, "STYLE"],
  [`n STYLE = SIMPLE`, "STYLE"],
  [`n+0(2) STYLE = SCIENTIFIC`, "STYLE"],
  [`condense( s ) STYLE = SIMPLE`, "STYLE"],
  [`cmax( val1 = s val2 = s ) STYLE = SCIENTIFIC`, "STYLE"],
  [`<any> STYLE = SCIENTIFIC EXPONENT = 2`, "EXPONENT"],
  [`<numeric> EXPONENT = 2`, "EXPONENT"],
  [`<any> EXPONENT = 2`, "EXPONENT"],
  [`i TIMESTAMP = ISO`, "TIMESTAMP"],
  [`f TIMEZONE = 'UTC'`, "TIMEZONE"],
  [`df TIMESTAMP = ISO`, "TIMESTAMP"],
  [`p TIMESTAMP = ISO`, "TIMESTAMP"],
  [`p TIMEZONE = 'UTC'`, "TIMEZONE"],
  [`c ALPHA = OUT DECIMALS = 2`, "DECIMALS"],
  [`c ALPHA = OUT DATE = ISO`, "DATE"],
  [`s ALPHA = IN NUMBER = USER`, "NUMBER"],
];

// ALPHA goes only with WIDTH and CASE
const alphaErrors: [string, string][] = [
  [`c WIDTH = 9 ALIGN = RIGHT ALPHA = OUT`, "ALIGN"],
  [`c WIDTH = 9 PAD = '0' ALPHA = OUT`, "PAD"],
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

const valueDeclarations = `
DATA i TYPE i VALUE -7.
DATA c TYPE c LENGTH 5 VALUE 'ab'.
DATA c1 TYPE c LENGTH 1 VALUE '*'.
DATA n TYPE n LENGTH 5.
DATA d TYPE d.
DATA t TYPE t.
DATA x TYPE x LENGTH 2.
DATA u TYPE utclong.
DATA df TYPE decfloat34.
DATA s TYPE string.
DATA r TYPE string.
DATA itab TYPE STANDARD TABLE OF i WITH EMPTY KEY.
DATA ctab TYPE STANDARD TABLE OF c WITH EMPTY KEY.
DATA ut TYPE STANDARD TABLE OF utclong WITH EMPTY KEY.
TYPES ty_c1 TYPE c LENGTH 1.
DATA ref TYPE REF TO ty_c1.
CONSTANTS k TYPE c LENGTH 1 VALUE '#'.
FIELD-SYMBOLS <c> TYPE c.
FIELD-SYMBOLS <st> TYPE string.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <cs> TYPE csequence.
FIELD-SYMBOLS <cl> TYPE clike.
FIELD-SYMBOLS <sm> TYPE simple.
FIELD-SYMBOLS <dt> TYPE data.
`;

const validValues = [
  `i WIDTH = 6 ALIGN = (i)`,
  `i ALIGN = CONV i( 2 )`,
  `i ALIGN = itab[ 1 ]`,
  `i WIDTH = d`,
  `i WIDTH = 9 PAD = c1`,
  `i WIDTH = 9 PAD = \`ab\``,
  `i WIDTH = 9 PAD = 'ab'`,
  `i WIDTH = 9 PAD = 'a' & 'b'`,
  `i WIDTH = 9 PAD = 'x'(001)`,
  `i WIDTH = 9 PAD = text-001`,
  `i WIDTH = 9 PAD = s`,
  `i WIDTH = 9 PAD = c+1(1)`,
  `i WIDTH = 9 PAD = k`,
  `i WIDTH = 9 PAD = sy-abcde`,
  `i WIDTH = 9 PAD = cl_abap_char_utilities=>horizontal_tab`,
  `i WIDTH = 9 PAD = ref->*`,
  `i WIDTH = 9 PAD = <c>`,
  `i WIDTH = 9 PAD = <st>`,
  `i WIDTH = 9 PAD = <any>`,
  `i WIDTH = 9 PAD = <cs>`,
  `i WIDTH = 9 PAD = <cl>`,
  `i WIDTH = 9 PAD = <sm>`,
  `i WIDTH = 9 PAD = <dt>`,
];

const valueErrors = [
  `i ALIGN = c`,
  `i ALIGN = 1`,
  `i ALIGN = -1`,
  `i ALIGN = '1'`,
  `i ALIGN = cl_abap_format=>a_left`,
  `i ZERO = abap_true`,
  `i CASE = c`,
  `i SIGN = c`,
  `i NUMBER = c`,
  `d DATE = c`,
  `t TIME = c`,
  `u TIMESTAMP = c`,
  `i ALIGN = abs( i )`,
  `i ALIGN = lines( itab )`,
  `i ALIGN = ( i + 1 )`,
  `i ALIGN = i + 1`,
  `i ALIGN = (u)`,
  `i ALIGN = CONV utclong( u )`,
  `i ALIGN = ut[ 1 ]`,
  `i WIDTH = u`,
  `i WIDTH = CONV utclong( u )`,
  `i DECIMALS = CONV utclong( u )`,
  `i WIDTH = 9 PAD = n`,
  `i WIDTH = 9 PAD = d`,
  `i WIDTH = 9 PAD = t`,
  `i WIDTH = 9 PAD = i`,
  `i WIDTH = 9 PAD = x`,
  `i WIDTH = 9 PAD = 1`,
  `i WIDTH = 9 PAD = -1`,
  `i WIDTH = 9 PAD = to_upper( c1 )`,
  `i WIDTH = 9 PAD = c1 && c1`,
  `i WIDTH = 9 PAD = |a|`,
  `i WIDTH = 9 PAD = ( c )`,
  `i WIDTH = 9 PAD = ctab[ 1 ]`,
  `df DECIMALS = u`,
  `df EXPONENT = u`,
  `df STYLE = (u)`,
  `df STYLE = c`,
  `df STYLE = 1`,
  `df STYLE = i`,
  `df STYLE = abs( i )`,
  `df STYLE = ( i + 1 )`,
  `c XSD = c`,
  `c XSD = 1`,
  `c ALPHA = abs( i )`,
  `c ALPHA = ( i + 1 )`,
  `c XSD = (u)`,
  `c ALPHA = (u)`,
];

// XSD excludes these options whatever its value
const xsdErrors: [string, string][] = [
  [`f XSD = YES SIGN = LEFT`, "SIGN"],
  [`f XSD = YES EXPONENT = 2`, "EXPONENT"],
  [`f XSD = YES STYLE = SCIENTIFIC`, "STYLE"],
  [`f XSD = YES CURRENCY = 'EUR'`, "CURRENCY"],
  [`f XSD = YES NUMBER = RAW`, "NUMBER"],
  [`f XSD = YES DECIMALS = 2`, "DECIMALS"],
  [`f XSD = YES COUNTRY = 'DE '`, "COUNTRY"],
  [`f XSD = NO SIGN = LEFT`, "SIGN"],
  [`f XSD = (k) SIGN = LEFT`, "SIGN"],
  [`d XSD = YES DATE = ISO`, "DATE"],
  [`t XSD = YES TIME = ISO`, "TIME"],
  [`u XSD = YES TIMESTAMP = ISO`, "TIMESTAMP"],
  [`u XSD = YES TIMEZONE = 'UTC'`, "TIMEZONE"],
  [`c XSD = YES ALPHA = OUT`, "ALPHA"],
  [`c XSD = YES SIGN = LEFT`, "SIGN"],
  [`s XSD = NO DECIMALS = 2`, "DECIMALS"],
  [`i XSD = (i) TIME = ISO`, "TIME"],
  [`p XSD = YES TIMESTAMP = ISO`, "TIMESTAMP"],
  [`d XSD = YES CURRENCY = 'EUR'`, "CURRENCY"],
  [`f SIGN = LEFT ZERO = NO XSD = YES`, "SIGN"],
];

const xsdValid = [
  `f XSD = YES ZERO = NO`,
  `f XSD = YES WIDTH = 30 ALIGN = RIGHT PAD = 'x' CASE = UPPER`,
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

  for (const [code, option] of typeErrors) {
    it(`error, ${code}`, async () => {
      const issues = await run(declarations + `r = |{ ${code} }|.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain(`Cannot apply ${option} to this type`);
    });
  }

  for (const {takes, codes} of operands) {
    for (const code of codes) {
      it(`options which can be applied to ${code}`, () => {
        for (const option of Object.keys(allOptions)) {
          const issues = runProgram(declarations + `r = |{ ${code} ${option} = ${allOptions[option]} }|.`);
          if (takes.includes(option)) {
            expect(issues[0]?.getMessage(), option).to.equal(undefined);
          } else {
            expect(issues.length, option).to.equal(1);
            expect(issues[0].getMessage()).to.contain(`Cannot apply ${option} to this type`);
          }
        }
      });
    }
  }

  for (const [code, option] of alphaErrors) {
    it(`error, ${code}`, async () => {
      const issues = await run(declarations + `r = |{ ${code} }|.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain(`ALPHA cannot be combined with ${option}`);
    });
  }

  for (const code of exponentErrors) {
    it(`error, ${code}`, () => {
      const issues = runProgram(declarations + `r = |{ ${code} }|.`);
      expect(issues[0]?.getMessage()).to.contain("Cannot apply EXPONENT to this type");
    });
  }

  for (const code of validValues) {
    it(`ok, option value, ${code}`, async () => {
      const issues = await run(valueDeclarations + `r = |{ ${code} }|.`);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  for (const [code, option] of xsdErrors) {
    it(`error, ${code}`, async () => {
      const issues = await run(declarations + `r = |{ ${code} }|.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain(`XSD cannot be combined with ${option}`);
    });
  }

  for (const code of xsdValid) {
    it(`ok, ${code}`, async () => {
      const issues = await run(declarations + `r = |{ ${code} }|.`);
      expect(issues[0]?.getMessage()).to.equal(undefined);
    });
  }

  for (const code of valueErrors) {
    it(`error, option value, ${code}`, async () => {
      const issues = await run(valueDeclarations + `r = |{ ${code} }|.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getKey()).to.equal("check_syntax");
    });
  }

  for (const option of dynamic) {
    it(`error, unknown data object in dynamic ${option}`, () => {
      // an operand of a void type takes every option
      const issues = runProgram(declarations + `r = |{ v ${option} = (nonexisting) }|.`);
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

  describe("XSD on an enumerated type", () => {
    const enums = `
DATA r TYPE string.
DATA k TYPE i.
DATA d TYPE d.
DATA u TYPE utclong.
TYPES: BEGIN OF ENUM en, e1, e2, END OF ENUM en.
TYPES bt TYPE c LENGTH 2.
TYPES: BEGIN OF ENUM bn BASE TYPE bt, b1 VALUE IS INITIAL, b2 VALUE 'AA', END OF ENUM bn.
DATA e TYPE en.
DATA b TYPE bn.
DATA: BEGIN OF ls, e TYPE en, END OF ls.
DATA tab TYPE STANDARD TABLE OF en WITH EMPTY KEY.
DATA ref TYPE REF TO en.
DATA x TYPE x LENGTH 2.
FIELD-SYMBOLS <e> TYPE en.
FIELD-SYMBOLS <any> TYPE any.
FIELD-SYMBOLS <simple> TYPE simple.
`;
    const errors = [
      `e XSD = YES`,
      `e XSD = NO`,
      `e XSD = (1)`,
      `e XSD = (k)`,
      `e WIDTH = 10 XSD = YES`,
      `e XSD = YES CASE = LOWER`,
      `b XSD = YES`,
      `ls-e XSD = YES`,
      `<e> XSD = YES`,
      `tab[ 1 ] XSD = YES`,
      `ref->* XSD = YES`,
      `CONV en( 1 ) XSD = YES`,
      `VALUE en( ) XSD = YES`,
      `COND #( WHEN k = 1 THEN e ) XSD = YES`,
    ];
    const fine = [
      `e`,
      `e CASE = LOWER WIDTH = 10 ALIGN = RIGHT PAD = 'x'`,
      `e WIDTH = 10 PAD = 'XSD = '`,
      `e && e XSD = YES`,
      `CONV string( e ) XSD = YES`,
      `CONV i( e ) XSD = YES`,
      `d XSD = YES`,
      `u XSD = YES`,
      `x XSD = YES`,
      `<any> XSD = YES`,
      `<simple> XSD = YES`,
    ];

    for (const code of errors) {
      it(`error, ${code}`, async () => {
        const issues = await run(enums + `r = |{ ${code} }|.`);
        expect(issues.length).to.equal(1);
        expect(issues[0].getMessage()).to.contain("Cannot apply XSD to this type");
      });
    }

    for (const code of fine) {
      it(`ok, ${code}`, async () => {
        const issues = await run(enums + `r = |{ ${code} }|.`);
        expect(issues[0]?.getMessage()).to.equal(undefined);
      });
    }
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
