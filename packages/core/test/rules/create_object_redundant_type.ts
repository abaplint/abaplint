import {expect} from "chai";
import {CreateObjectRedundantType} from "../../src/rules";
import {MemoryFile} from "../../src/files/memory_file";
import {Registry} from "../../src/registry";
import {testRule, testRuleFix} from "./_utils";

const classes = `INTERFACE lif_repo.
ENDINTERFACE.
CLASS lcl_repo DEFINITION.
  PUBLIC SECTION.
    INTERFACES lif_repo.
    DATA mo_next TYPE REF TO lcl_repo.
    METHODS constructor IMPORTING iv_name TYPE string OPTIONAL EXCEPTIONS error.
ENDCLASS.
CLASS lcl_repo IMPLEMENTATION.
  METHOD constructor.
  ENDMETHOD.
ENDCLASS.
CLASS lcl_sub DEFINITION INHERITING FROM lcl_repo.
ENDCLASS.
CLASS lcl_sub IMPLEMENTATION.
ENDCLASS.
`;

const tests = [
  {abap: "parser error.", cnt: 0},

  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo TYPE lcl_repo.`, cnt: 1, fix: true},
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo TYPE LCL_REPO.`, cnt: 1, fix: true},
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo.
CREATE OBJECT lo_repo->mo_next TYPE lcl_repo.`, cnt: 1, fix: true},
  {abap: classes + `TYPES: BEGIN OF ty_row,
         ref TYPE REF TO lcl_repo,
       END OF ty_row.
DATA row TYPE ty_row.
CREATE OBJECT row-ref TYPE lcl_repo.`, cnt: 1, fix: true},
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
DATA lo_sub TYPE REF TO lcl_sub.
CREATE OBJECT: lo_repo TYPE lcl_repo, lo_sub TYPE lcl_sub.`, cnt: 2, fix: true},
  // the class is defined after the variable
  {abap: `CLASS lcl_later DEFINITION DEFERRED.
DATA lo_later TYPE REF TO lcl_later.
CLASS lcl_later DEFINITION.
ENDCLASS.
CLASS lcl_later IMPLEMENTATION.
ENDCLASS.
START-OF-SELECTION.
  CREATE OBJECT lo_later TYPE lcl_later.`, cnt: 1, fix: true},
  // a comment or pragma would be lost
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo "comment
  TYPE lcl_repo.`, cnt: 1, fix: false},

  // no TYPE
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo.`, cnt: 0},
  // another class, an interface, a generic reference
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo TYPE lcl_sub.`, cnt: 0},
  {abap: classes + `DATA li_repo TYPE REF TO lif_repo.
CREATE OBJECT li_repo TYPE lcl_repo.`, cnt: 0},
  {abap: classes + `DATA lo_repo TYPE REF TO object.
CREATE OBJECT lo_repo TYPE lcl_repo.`, cnt: 0},
  // dynamic
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo TYPE ('LCL_REPO').`, cnt: 0},
  // the definition is not known
  {abap: `DATA lo_repo TYPE REF TO zcl_not_found.
CREATE OBJECT lo_repo TYPE zcl_not_found.`, cnt: 0},
  // the macro can be used with other variables
  {abap: classes + `DATA lo_repo TYPE REF TO lcl_repo.
DEFINE _create.
  CREATE OBJECT &1 TYPE lcl_repo.
END-OF-DEFINITION.
_create lo_repo.`, cnt: 0},
];

testRule(tests, CreateObjectRedundantType);

const fixes = [
  {
    input: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo TYPE lcl_repo.`,
    output: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo.`,
  },
  {
    input: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo
  TYPE lcl_repo
  EXPORTING
    iv_name = 'A'
  EXCEPTIONS
    error   = 1.`,
    output: classes + `DATA lo_repo TYPE REF TO lcl_repo.
CREATE OBJECT lo_repo
  EXPORTING
    iv_name = 'A'
  EXCEPTIONS
    error   = 1.`,
  },
];

testRuleFix(fixes, CreateObjectRedundantType);

describe("create_object_redundant_type, global classes", () => {
  it("attribute with a global class", () => {
    const reg = new Registry().addFiles([
      new MemoryFile("zcl_repo.clas.abap", `CLASS zcl_repo DEFINITION PUBLIC.
ENDCLASS.
CLASS zcl_repo IMPLEMENTATION.
ENDCLASS.`),
      new MemoryFile("zcl_user.clas.abap", `CLASS zcl_user DEFINITION PUBLIC.
  PUBLIC SECTION.
    DATA mo_repo TYPE REF TO zcl_repo.
    METHODS run.
ENDCLASS.
CLASS zcl_user IMPLEMENTATION.
  METHOD run.
    CREATE OBJECT me->mo_repo TYPE zcl_repo.
  ENDMETHOD.
ENDCLASS.`)]).parse();
    const issues = new CreateObjectRedundantType().initialize(reg).run(reg.getObject("CLAS", "ZCL_USER")!);
    expect(issues.length).to.equal(1);
  });
});
