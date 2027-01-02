import {expect} from "chai";
import {runProgram} from "./_syntax_utils";

const message = `Field type "utclong" does not permit substrings to be accessed`;

describe("syntax.ts, offset or length on a utclong", () => {
  const program = (code: string): string => `
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    CLASS-DATA attr TYPE utclong.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
ENDCLASS.
TYPES: BEGIN OF ty_struc,
         u TYPE utclong,
       END OF ty_struc.
DATA u TYPE utclong.
DATA u2 TYPE utclong.
DATA s TYPE string.
DATA off TYPE i.
CONSTANTS len TYPE i VALUE 8.
DATA struc TYPE ty_struc.
DATA ref TYPE REF TO utclong.
DATA sref TYPE REF TO ty_struc.
FIELD-SYMBOLS <u> TYPE utclong.
${code}`;

  const errors: string[] = [
    `s = u+1(1).`,
    `s = u(1).`,
    `s = u+1.`,
    `s = u+1(*).`,
    `s = u+0(27).`,
    `s = u+off.`,
    `s = u(off).`,
    `u+1(1) = 'a'.`,
    `u(1) = 'a'.`,
    `u+off = 'a'.`,
    `u(off) = 'a'.`,
    `s = struc-u(1).`,
    `struc-u+1 = 'a'.`,
    `s = <u>+1.`,
    `s = <u>(1).`,
    `<u>+1 = 'a'.`,
    `<u>(1) = 'a'.`,
    `s = ref->*(1).`,
    `ref->*(1) = 'a'.`,
    `s = sref->u(1).`,
    `sref->u+1(1) = 'a'.`,
    `s = lcl=>attr(1).`,
    `lcl=>attr(1) = 'a'.`,
    `ASSIGN u+1(1) TO FIELD-SYMBOL(<f>).`,
    `CLEAR u(1).`,
    `IF u(1) = 'a'. ENDIF.`,
    `s = |{ u+1(1) }|.`,
  ];

  for (const abap of errors) {
    it("error: " + abap, () => {
      const issues = runProgram(program(abap));
      expect(issues.map(i => i.getMessage())).to.include(message);
    });
  }

  // the offset 0, the length "*" and the length 8 take the whole field
  const ok: string[] = [
    `s = u(8).`,
    `s = u+0(8).`,
    `u(8) = s.`,
    `s = u(len).`,
    `u2 = <u>(8).`,
    `u2 = u+0.`,
    `u2 = u+00.`,
    `u2 = u(*).`,
    `u2 = u+0(*).`,
    `u+0 = u2.`,
    `u+0(*) = u2.`,
    `u2 = <u>+0(*).`,
  ];

  for (const abap of ok) {
    it("ok: " + abap, () => {
      const issues = runProgram(program(abap));
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }
});

describe("syntax.ts, a utclong as offset or length", () => {
  const program = (code: string): string => `
DATA off TYPE utclong.
DATA c TYPE c LENGTH 5.
DATA s TYPE string.
DATA i TYPE i.
DATA n TYPE n LENGTH 1.
${code}`;

  const errors: string[] = [
    `s = c+off.`,
    `s = c(off).`,
    `s = c+off(1).`,
    `c+off = s.`,
    `c(off) = s.`,
  ];

  for (const abap of errors) {
    it("error: " + abap, () => {
      const issues = runProgram(program(abap));
      expect(issues.map(i => i.getMessage())).to.include(`"off" of type utclong cannot be used as an offset or length`);
    });
  }

  const ok: string[] = [
    `s = c+i(i).`,
    `s = c+n(n).`,
  ];

  for (const abap of ok) {
    it("ok: " + abap, () => {
      const issues = runProgram(program(abap));
      expect(issues.map(i => i.getMessage())).to.deep.equal([]);
    });
  }
});
