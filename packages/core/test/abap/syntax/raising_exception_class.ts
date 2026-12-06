import {expect} from "chai";
import {runProgram} from "./syntax";
import {LanguageVersion, Release} from "../../../src/version";

const program = (classes: string, raising: string): string => `
REPORT zraising.
${classes}
CLASS lcl DEFINITION.
  PUBLIC SECTION.
    METHODS meth RAISING ${raising}.
ENDCLASS.
CLASS lcl IMPLEMENTATION.
  METHOD meth.
  ENDMETHOD.
ENDCLASS.`;

const ROOT = `
CLASS cx_root DEFINITION ABSTRACT.
ENDCLASS.
CLASS cx_root IMPLEMENTATION.
ENDCLASS.`;

const lclass = (name: string, superclass: string) => `
CLASS ${name} DEFINITION INHERITING FROM ${superclass}.
ENDCLASS.
CLASS ${name} IMPLEMENTATION.
ENDCLASS.`;

const run = (source: string, release = Release.v754) => runProgram(source, undefined, release);

describe("syntax.ts, RAISING of a class that is not a subclass of CX_STATIC_CHECK or CX_DYNAMIC_CHECK", () => {

  it("error, CX_ROOT", () => {
    const issues = run(program("", "cx_root"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.equal(
      "RAISING CX_ROOT, only subclasses of CX_STATIC_CHECK or CX_DYNAMIC_CHECK can be declared before 7.55");
  });

  it("error, CX_NO_CHECK", () => {
    const issues = run(program("", "cx_no_check"), Release.v750);
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("RAISING CX_NO_CHECK,");
  });

  it("error, subclass of CX_ROOT", () => {
    const issues = run(program(ROOT + lclass("lcx", "cx_root"), "lcx"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("RAISING LCX,");
  });

  it("error, indirect subclass of CX_NO_CHECK", () => {
    const classes = ROOT + lclass("cx_no_check", "cx_root") + lclass("lcx", "cx_no_check") + lclass("lcx_sub", "lcx");
    const issues = run(program(classes, "lcx_sub"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("RAISING LCX_SUB,");
  });

  it("error, class defined after the method, DEFINITION DEFERRED", () => {
    const deferred = ROOT + `
CLASS lcx DEFINITION DEFERRED.`;
    const issues = run(program(deferred, "lcx") + lclass("cx_no_check", "cx_root") + lclass("lcx", "cx_no_check"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("RAISING LCX,");
  });

  it("error, the second class of the RAISING clause", () => {
    const issues = run(program("", "cx_static_check cx_root"));
    expect(issues.length).to.equal(1);
    expect(issues[0].getMessage()).to.include("RAISING CX_ROOT,");
  });

  it("ok, CX_STATIC_CHECK and CX_DYNAMIC_CHECK", () => {
    expect(run(program("", "cx_static_check cx_dynamic_check")).length).to.equal(0);
  });

  it("ok, indirect subclass of CX_STATIC_CHECK", () => {
    const classes = ROOT + lclass("cx_static_check", "cx_root") + lclass("lcx", "cx_static_check") + lclass("lcx_sub", "lcx");
    expect(run(program(classes, "lcx_sub")).length).to.equal(0);
  });

  it("ok, void class", () => {
    expect(run(program("", "cx_sy_zerodivide")).length).to.equal(0);
  });

  it("ok, CX_ROOT and CX_NO_CHECK from 7.55", () => {
    expect(run(program("", "cx_no_check cx_root"), Release.v755).length).to.equal(0);
    expect(run(program("", "cx_no_check cx_root"), Release.Newest).length).to.equal(0);
  });

  it("ok, CX_ROOT in ABAP for Cloud", () => {
    const issues = runProgram(program("", "cx_root"), undefined, Release.v754, undefined, LanguageVersion.Cloud);
    expect(issues.length).to.equal(0);
  });

});
