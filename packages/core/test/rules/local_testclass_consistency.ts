import {expect} from "chai";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {LocalTestclassConsistency} from "../../src/rules";
import {Issue} from "../../src/issue";
import {IFile} from "../../src/files/_ifile";
import {LocalTestclassConsistencyConf} from "../../src/rules/local_testclass_consistency";

async function findIssues(files: IFile[], conf?: LocalTestclassConsistencyConf): Promise<readonly Issue[]> {
  const reg = new Registry().addFiles(files);
  await reg.parseAsync();
  const rule = new LocalTestclassConsistency();
  if (conf) {
    rule.setConfig(conf);
  }
  return rule.initialize(reg).run(reg.getFirstObject()!);
}

const testMain = `CLASS zcl_cut DEFINITION PUBLIC FINAL CREATE PUBLIC.
  PUBLIC SECTION.
    METHODS run.
ENDCLASS.
CLASS zcl_cut IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`;

function checkTestMethodsOn(): LocalTestclassConsistencyConf {
  const conf = new LocalTestclassConsistencyConf();
  conf.checkTestMethods = true;
  return conf;
}

async function findTestclassIssues(testclasses: string,
                                   conf: LocalTestclassConsistencyConf = checkTestMethodsOn()): Promise<readonly Issue[]> {
  return findIssues([
    new MemoryFile("zcl_cut.clas.abap", testMain),
    new MemoryFile("zcl_cut.clas.testclasses.abap", testclasses),
  ], conf);
}

describe("Rule: local_testclass_consistency", () => {

  describe("checkFixtureMethods", () => {
    const source = `CLASS ltc_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup FOR TESTING.
    METHODS Teardown FOR TESTING.
    CLASS-METHODS class_setup FOR TESTING.
    CLASS-METHODS class_teardown FOR TESTING.
    METHODS test_setup FOR TESTING.
ENDCLASS.`;

    it("reports FOR TESTING at each fixture, even with a regular test", async () => {
      const conf = new LocalTestclassConsistencyConf();
      conf.checkFixtureMethods = true;
      const issues = await findTestclassIssues(source, conf);
      expect(issues.map(i => i.getStart().getRow())).to.deep.equal([3, 4, 5, 6]);
    });

    it("is off by default", async () => {
      const issues = await findTestclassIssues(source, new LocalTestclassConsistencyConf());
      expect(issues.length).to.equal(0);
    });

    it("allows fixture declarations without FOR TESTING", async () => {
      const conf = new LocalTestclassConsistencyConf();
      conf.checkFixtureMethods = true;
      const issues = await findTestclassIssues(`CLASS ltc_test DEFINITION FINAL FOR TESTING.
  PRIVATE SECTION.
    METHODS setup.
    CLASS-METHODS class_teardown.
    METHODS test_setup FOR TESTING.
ENDCLASS.`, conf);
      expect(issues.length).to.equal(0);
    });
  });

  it("parser error, no issues expected", async () => {
    const file = new MemoryFile("zfoo.prog.abap", "hello world.");
    const issues = await findIssues([file]);
    expect(issues.length).to.equal(0);
  });

  it("missing X in xml", async () => {
    const xml = new MemoryFile("zcl_abapgit_testing_test.clas.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_ABAPGIT_TESTING_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>test test</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
    <WITH_UNIT_TESTS>nope, not set</WITH_UNIT_TESTS>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`);
    const testclass = new MemoryFile("zcl_abapgit_testing_test.clas.testclasses.abap", `* if it exists, check XML`);
    const main = new MemoryFile("zcl_abapgit_testing_test.clas.abap", `class ZCL_ABAPGIT_TESTING_TEST definition
    public
    final
    create public .
  public section.
  protected section.
  private section.
    methods FOOBAR .
  ENDCLASS.
  CLASS ZCL_ABAPGIT_TESTING_TEST IMPLEMENTATION.
    method FOOBAR.
    endmethod.
  ENDCLASS.`);
    const issues = await findIssues([xml, testclass, main]);
    expect(issues.length).to.equal(1);
  });

  it("X in xml, but no testclasses", async () => {
    const xml = new MemoryFile("zcl_abapgit_testing_test.clas.xml", `<?xml version="1.0" encoding="utf-8"?>
<abapGit version="v1.0.0" serializer="LCL_OBJECT_CLAS" serializer_version="v1.0.0">
 <asx:abap xmlns:asx="http://www.sap.com/abapxml" version="1.0">
  <asx:values>
   <VSEOCLASS>
    <CLSNAME>ZCL_ABAPGIT_TESTING_TEST</CLSNAME>
    <LANGU>E</LANGU>
    <DESCRIPT>test test</DESCRIPT>
    <STATE>1</STATE>
    <CLSCCINCL>X</CLSCCINCL>
    <FIXPT>X</FIXPT>
    <UNICODE>X</UNICODE>
    <WITH_UNIT_TESTS>X</WITH_UNIT_TESTS>
   </VSEOCLASS>
  </asx:values>
 </asx:abap>
</abapGit>`);
    const main = new MemoryFile("zcl_abapgit_testing_test.clas.abap", `class ZCL_ABAPGIT_TESTING_TEST definition
    public
    final
    create public .
  public section.
  protected section.
  private section.
    methods FOOBAR .
  ENDCLASS.
  CLASS ZCL_ABAPGIT_TESTING_TEST IMPLEMENTATION.
    method FOOBAR.
    endmethod.
  ENDCLASS.`);
    const issues = await findIssues([xml, main]);
    expect(issues.length).to.equal(1);
  });

  describe("test class without test methods", () => {

    it("DURATION and RISK LEVEL, no method FOR TESTING", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_create_where_clause DEFINITION FINAL FOR TESTING
  DURATION SHORT
  RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    DATA cut TYPE REF TO zcl_cut.
    METHODS setup.
ENDCLASS.
CLASS ltc_create_where_clause IMPLEMENTATION.
  METHOD setup.
    cut = NEW #( ).
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("ltc_create_where_clause");
    });

    it("RISK LEVEL only, no method FOR TESTING", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_test DEFINITION FINAL FOR TESTING RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_test IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(1);
    });

    it("DURATION only, no method FOR TESTING", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_test DEFINITION FINAL FOR TESTING DURATION SHORT.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_test IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(1);
    });

    it("has a method FOR TESTING, no issue", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
    METHODS run FOR TESTING.
ENDCLASS.
CLASS ltc_test IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
  METHOD run.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(0);
    });

    it("FOR TESTING without DURATION and RISK LEVEL, a test double, no issue", async () => {
      const issues = await findTestclassIssues(`
CLASS ltd_double DEFINITION FINAL FOR TESTING.
  PUBLIC SECTION.
    METHODS get RETURNING VALUE(rv) TYPE i.
ENDCLASS.
CLASS ltd_double IMPLEMENTATION.
  METHOD get.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(0);
    });

    it("ABSTRACT, no issue", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_base DEFINITION ABSTRACT FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PROTECTED SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_base IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(0);
    });

    it("inherits FOR TESTING method from local abstract test class, no issue", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_base DEFINITION ABSTRACT FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PROTECTED SECTION.
    METHODS run FOR TESTING.
ENDCLASS.
CLASS ltc_base IMPLEMENTATION.
  METHOD run.
  ENDMETHOD.
ENDCLASS.
CLASS ltc_sub DEFINITION FINAL INHERITING FROM ltc_base FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_sub IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(0);
    });

    it("inherits from local class without FOR TESTING methods, issue", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_base DEFINITION ABSTRACT FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PROTECTED SECTION.
    METHODS helper.
ENDCLASS.
CLASS ltc_base IMPLEMENTATION.
  METHOD helper.
  ENDMETHOD.
ENDCLASS.
CLASS ltc_sub DEFINITION FINAL INHERITING FROM ltc_base FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_sub IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(1);
      expect(issues[0].getMessage()).to.contain("ltc_sub");
    });

    it("superclass cannot be resolved, no issue", async () => {
      const issues = await findTestclassIssues(`
CLASS ltc_sub DEFINITION FINAL INHERITING FROM zcl_some_global_base FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_sub IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`);
      expect(issues.length).to.equal(0);
    });

    it("local test class in a program, issue", async () => {
      const issues = await findIssues([new MemoryFile("zprog.prog.abap", `REPORT zprog.
CLASS ltc_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_test IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`)], checkTestMethodsOn());
      expect(issues.length).to.equal(1);
    });

    it("option off by default, no issue", async () => {
      const conf = new LocalTestclassConsistencyConf();
      const issues = await findTestclassIssues(`
CLASS ltc_test DEFINITION FINAL FOR TESTING DURATION SHORT RISK LEVEL HARMLESS.
  PRIVATE SECTION.
    METHODS setup.
ENDCLASS.
CLASS ltc_test IMPLEMENTATION.
  METHOD setup.
  ENDMETHOD.
ENDCLASS.`, conf);
      expect(issues.length).to.equal(0);
    });

  });

});
