import {testRule} from "./_utils";
import {Abapdoc, AbapdocConf} from "../../src/rules/abapdoc";
import {expect} from "chai";
import {MemoryFile, Registry} from "../../src";

const defaultConfigTests = [
  // all public methods have abapdoc
  {
    abap: `
    "! hello
    CLASS zcl_foo DEFINITION PUBLIC.
              PUBLIC SECTION.
                METHODS:
                  "! doc
                  "! doc
                  foobar RETURNING VALUE(rv_string) TYPE string,
                  "! doc
                  moobar RETURNING VALUE(rv_string) TYPE string.
              PROTECTED SECTION.
                METHODS:
                  coobar RETURNING VALUE(rv_string) TYPE string,
                  doobar RETURNING VALUE(rv_string) TYPE string.
            ENDCLASS.`, cnt: 0,
  },

  // one method is lacking abapdoc
  {
    abap: `
    "! hello
    CLASS zcl_foo DEFINITION PUBLIC.
              PUBLIC SECTION.
              METHODS:
                "! doc
                "! doc
                foobar RETURNING VALUE(rv_string) TYPE string,
                moobar RETURNING VALUE(rv_string) TYPE string.
          ENDCLASS.`, cnt: 1,
  },

  // two methods are lacking abapdoc
  {
    abap: `
    "! hello
    CLASS zcl_foo DEFINITION PUBLIC.
              PUBLIC SECTION.
                METHODS:
                  foobar RETURNING VALUE(rv_string) TYPE string,
                  moobar RETURNING VALUE(rv_string) TYPE string.
            ENDCLASS.`, cnt: 2,
  },

  // method-definitions without chaining, one is lacking abapdoc
  {
    abap: `
    "! hello
    CLASS zcl_foo DEFINITION PUBLIC.
              PUBLIC SECTION.
                  METHODS foobar RETURNING VALUE(rv_string) TYPE string.
                  "! doc
                  METHODS moobar RETURNING VALUE(rv_string) TYPE string.
            ENDCLASS.`, cnt: 1,
  },

  // interface: two method definitions without abapdoc
  {
    abap: `
    "! hello
    INTERFACE zif_foo PUBLIC.
              METHODS:
                 foobar RETURNING VALUE(rv_string) TYPE string,
                 moobar RETURNING VALUE(rv_string) TYPE string.
            ENDINTERFACE.`, cnt: 2,
  },

  // interface: all methods have abapdoc
  {
    abap: `
    "! hello
    INTERFACE zif_foo PUBLIC.
              METHODS:
                 "! doc
                 foobar RETURNING VALUE(rv_string) TYPE string,
                 "! doc
                 moobar RETURNING VALUE(rv_string) TYPE string.
            ENDINTERFACE.`, cnt: 0,
  },

  // local interface: no check with default config
  {
    abap: `
    "! hello
    INTERFACE zif_foo.
              METHODS:
                 foobar RETURNING VALUE(rv_string) TYPE string,
                 moobar RETURNING VALUE(rv_string) TYPE string.
            ENDINTERFACE.`, cnt: 0,
  },

  // local class: no check with default config
  {
    abap: `
    "! hello
    CLASS lcl_foo DEFINITION.
              PUBLIC SECTION.
                METHODS:
                  foobar RETURNING VALUE(rv_string) TYPE string,
                  moobar RETURNING VALUE(rv_string) TYPE string.
              PROTECTED SECTION.
                METHODS:
                  coobar RETURNING VALUE(rv_string) TYPE string,
                  doobar RETURNING VALUE(rv_string) TYPE string.
            ENDCLASS.`, cnt: 0,
  },
  {
    abap: ` "! hello
    CLASS zcl_foo DEFINITION PUBLIC.
              PUBLIC SECTION.
                METHODS:
                  foobar REDEFINITION,
                  moo.
            ENDCLASS.`, cnt: 1,
  },
  {
    abap: ` "! hello
    CLASS zcl_foo DEFINITION PUBLIC.
              PUBLIC SECTION.
                METHODS:
                  foobar REDEFINITION
            ENDCLASS.`, cnt: 0,
  },
  {
    abap: `INTERFACE if_test PUBLIC.
  "! <p class="shorttext synchronized" lang="en">Text</p>
  METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 0,
  },
  {
    abap: `
INTERFACE if_test PUBLIC.
  "! <p class="shorttext synchronized" lang="en"></p>
  METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 1,
  },
  {
    abap: `
INTERFACE if_test PUBLIC.
    "! <p class="shorttext synchronized" lang="en"></p>
    "!
    "! @parameter input | <p class="shorttext synchronized" lang="en"></p>
    METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 2,
  },
  {
    abap: `
INTERFACE if_test PUBLIC.
"! <p class="shorttext synchronized" lang="en"></p>
"!
"! @parameter input | <p class="shorttext synchronized" lang="en"></p>
"! @parameter result | <p class="shorttext synchronized" lang="en"></p>

    METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 1,
  },
  {
    abap: `
INTERFACE if_test PUBLIC.
"! <p class="shorttext synchronized" lang="en"></p>
"!
"! @parameter | <p class="shorttext synchronized" lang="en"></p>
"! <p class="shorttext synchronized" lang="en">Parameter 2</p>
    METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 2,
  },
  {
    abap: `
INTERFACE if_test PUBLIC.
"! <p class="shorttext synchronized" lang="en"></p>
"!
"! @parameter parameters | parameters structure:<ul><li></li></ul>
    METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 2,
  },
  {
    abap: `
INTERFACE if_test PUBLIC.
"! <p class="shorttext synchronized" lang="en">Test</p>
"!
"! @parameter parameters | parameters structure:<ul><li>test param 1</li></ul>
    METHODS
    calculate RAISING cx_test.
ENDINTERFACE.`, cnt: 0,
  },
  // glocal class for testing: don't check any with default
  {
    abap: `
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          foobar FOR TESTING,
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 0,
  },
  // glocal class for testing: don't check any with default
  {
    abap: `
    "! docu
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          "! docu
          foobar FOR TESTING,
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 0,
  },
  // glocal class for testing: don't check any with default
  {
    abap: `
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          "! docu
          foobar FOR TESTING,
          "! docu
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 0,
  },
  // glocal class for testing: don't check any with default
  {
    abap: `
    "! docu
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          "! docu
          foobar FOR TESTING,
          "! docu
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 0,
  },
  // method identifier on first row, https://github.com/abaplint/abaplint/issues/4335
  {
    abap: `INTERFACE zif_x PUBLIC. METHODS m. ENDINTERFACE.`, cnt: 1,
  },
];

testRule(defaultConfigTests, Abapdoc, undefined, `rule: abapdoc`);


const localCheckActiveTests = [
  // local class, check active, missing abapdoc
  {
    abap: `"! hello
    CLASS lcl_foo_local DEFINITION.
              PUBLIC SECTION.
                METHODS:
                  foobar_loc RETURNING VALUE(rv_string) TYPE string,
                  moobar_loc RETURNING VALUE(rv_string) TYPE string.
              PROTECTED SECTION.
                METHODS:
                  coobar RETURNING VALUE(rv_string) TYPE string,
                  doobar RETURNING VALUE(rv_string) TYPE string.
            ENDCLASS.`, cnt: 2,
  },

  // local class, check active, required abapdoc provided
  {
    abap: `"! hello
    CLASS zcl_foo_local DEFINITION PUBLIC.
              PUBLIC SECTION.
              METHODS:
                "! doc
                foobar RETURNING VALUE(rv_string) TYPE string,
                "! doc
                moobar RETURNING VALUE(rv_string) TYPE string.
          ENDCLASS.`, cnt: 0,
  },

  // method identifier on first row, https://github.com/abaplint/abaplint/issues/4335
  {
    abap: `CLASS lcl DEFINITION. PUBLIC SECTION. METHODS m. ENDCLASS. CLASS lcl IMPLEMENTATION. METHOD m. ENDMETHOD. ENDCLASS.`,
    cnt: 1,
  },

  // abapdoc on first row, method on second row
  {
    abap: `"! doc
CLASS lcl DEFINITION. PUBLIC SECTION. METHODS m. ENDCLASS. CLASS lcl IMPLEMENTATION. METHOD m. ENDMETHOD. ENDCLASS.`,
    cnt: 0,
  },

];

const localCheckConfig = new AbapdocConf();
localCheckConfig.checkLocal = true;

testRule(localCheckActiveTests, Abapdoc, localCheckConfig, `rule: abapdoc, localCheckActive`);

const ignoreTestMethodsInactiveTests = [
  {
    // global class for testing: check only methods, two missing
    abap: `
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          foobar FOR TESTING,
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 2,
  },
  {
    // global class for testing: check only methods, class missing okay
    abap: `
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          "! docu
          foobar FOR TESTING,
          "! docu
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 0,
  },
];

const ignoreTestMethodsConfig = new AbapdocConf();
ignoreTestMethodsConfig.ignoreTestClasses = false;

testRule(ignoreTestMethodsInactiveTests, Abapdoc, ignoreTestMethodsConfig, `rule: abapdoc, ignoreTestMethodsInactive`);

const ignoreTestClassesInactiveTests = [
  {
    // global class for testing: check all, three missing
    abap: `
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          foobar FOR TESTING,
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 3,
  },
  {
    // global class for testing: check all, class missing error
    abap: `
    CLASS zcl_foo DEFINITION PUBLIC FOR TESTING.
      PUBLIC SECTION.
        METHODS:
          "! docu
          foobar FOR TESTING,
          "! docu
          moobar FOR TESTING.
    ENDCLASS.`, cnt: 1,
  },
];

const ignoreTestClassesConfig = new AbapdocConf();
ignoreTestClassesConfig.ignoreTestClasses = false;
ignoreTestClassesConfig.classDefinition = true;

testRule(ignoreTestClassesInactiveTests, Abapdoc, ignoreTestClassesConfig, `rule: abapdoc, ignoreTestClassesInactive`);

const constructorClass = `"! Factory
CLASS zcl_factory DEFINITION PUBLIC CREATE PRIVATE.
  PUBLIC SECTION.
    METHODS constructor.
    "! Create an instance
    CLASS-METHODS create RETURNING VALUE(result) TYPE REF TO zcl_factory.
ENDCLASS.`;

testRule([{abap: constructorClass, cnt: 1}], Abapdoc, undefined, "rule: abapdoc, constructor required by default");

const optionalConstructor = new AbapdocConf();
optionalConstructor.classDefinition = true;
optionalConstructor.ignoreConstructors = true;
testRule([
  {abap: constructorClass, cnt: 0},
  {abap: constructorClass.replace('"! Factory', ""), cnt: 1},
  {abap: constructorClass.replace('"! Create an instance', ""), cnt: 1},
  {abap: constructorClass.replace("METHODS constructor.", "CLASS-METHODS CLASS_CONSTRUCTOR."), cnt: 0},
  {abap: constructorClass.replace("constructor.", "constructor_helper."), cnt: 1},
], Abapdoc, optionalConstructor, "rule: abapdoc, optional constructors");

describe("Rule: abapdoc", () => {

  it("basic intf", async () => {
    const abap = `
    INTERFACE zif_foo PUBLIC.
      " hello world
      METHODS moobar RETURNING VALUE(rv_string) TYPE string.
    ENDINTERFACE.`;
    const reg = new Registry().addFile(new MemoryFile("zif_foo.intf.abap", abap));
    await reg.parseAsync();
    const rule = new Abapdoc();
    const issues = rule.run(reg.getFirstObject()!);
    expect(issues[0]?.getMessage()).to.not.include("hello");
  });

});