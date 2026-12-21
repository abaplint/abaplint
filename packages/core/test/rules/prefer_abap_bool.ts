import {expect} from "chai";
import {testRule, testRuleFix} from "./_utils";
import {PreferAbapBool} from "../../src/rules";
import {Registry} from "../../src/registry";
import {MemoryFile} from "../../src/files/memory_file";

const tests = [
  // negative cases
  {abap: `DATA foo TYPE i.`, cnt: 0},
  {abap: `DATA foo TYPE abap_bool.`, cnt: 0},
  {abap: `DATA foo TYPE string.`, cnt: 0},
  {abap: `DATA foo LIKE bar.`, cnt: 0},
  // XFELD
  {abap: `DATA foo TYPE xfeld.`, cnt: 1},
  {abap: `DATA foo TYPE XFELD.`, cnt: 1},
  // SAP_BOOL
  {abap: `DATA foo TYPE sap_bool.`, cnt: 1},
  {abap: `CLASS lcl DEFINITION. PUBLIC SECTION. CLASS-DATA foo TYPE sap_bool. ENDCLASS. CLASS lcl IMPLEMENTATION. ENDCLASS.`, cnt: 1},
  // BOOLE_D
  {abap: `DATA foo TYPE boole_d.`, cnt: 1},
  // FLAG
  {abap: `DATA foo TYPE flag.`, cnt: 1},
  // CONSTANTS
  {abap: `CONSTANTS c_true TYPE xfeld VALUE 'X'.`, cnt: 1},
  {abap: `CONSTANTS c_true TYPE abap_bool VALUE abap_true.`, cnt: 0},
  // TYPES
  {abap: `TYPES ty_bool TYPE xfeld.`, cnt: 1},
  {abap: `TYPES ty_bool TYPE abap_bool.`, cnt: 0},
  // FIELD-SYMBOLS
  {abap: `FIELD-SYMBOLS <fs> TYPE xfeld.`, cnt: 1},
  {abap: `FIELD-SYMBOLS <fs> TYPE abap_bool.`, cnt: 0},
  {abap: `FIELD-SYMBOLS <fs> TYPE flag.`, cnt: 1},
  // method, event and form parameters
  {abap: `CLASS lcl DEFINITION. PUBLIC SECTION. METHODS m IMPORTING iv_a TYPE flag. ENDCLASS. CLASS lcl IMPLEMENTATION. ENDCLASS.`, cnt: 1},
  {abap: `INTERFACE lif. METHODS m EXPORTING ev_a TYPE xfeld. ENDINTERFACE.`, cnt: 1},
  {abap: `INTERFACE lif. METHODS m CHANGING cv_a TYPE boole_d. ENDINTERFACE.`, cnt: 1},
  {abap: `INTERFACE lif. CLASS-METHODS s RETURNING VALUE(rv) TYPE xfeld. ENDINTERFACE.`, cnt: 1},
  {
    abap: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE flag iv_b TYPE i EXPORTING ev_a TYPE sap_bool
             CHANGING cv_a TYPE xfeld RETURNING VALUE(rv) TYPE boole_d. ENDINTERFACE.`,
    cnt: 4,
  },
  {abap: `INTERFACE lif. METHODS m IMPORTING VALUE(iv_a) TYPE flag DEFAULT abap_true. ENDINTERFACE.`, cnt: 1},
  {abap: `INTERFACE lif. EVENTS ev EXPORTING VALUE(ev_a) TYPE flag. ENDINTERFACE.`, cnt: 1},
  {abap: `INTERFACE lif. CLASS-EVENTS ev EXPORTING VALUE(ev_a) TYPE xfeld OPTIONAL. ENDINTERFACE.`, cnt: 1},
  {abap: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE flag. ENDINTERFACE.`, cnt: 1},
  {abap: `FORM foo USING pv_a TYPE flag. ENDFORM.`, cnt: 1},
  {abap: `FORM foo CHANGING pv_a TYPE xfeld. ENDFORM.`, cnt: 1},
  {abap: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE abap_bool RETURNING VALUE(rv) TYPE abap_bool. ENDINTERFACE.`, cnt: 0},
  {abap: `INTERFACE lif. TYPES ty_flag TYPE abap_bool. METHODS m IMPORTING iv_a TYPE ty_flag. ENDINTERFACE.`, cnt: 0},
  {abap: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE zif_x=>flag. ENDINTERFACE.`, cnt: 0},
  {abap: `INTERFACE lif. METHODS m IMPORTING iv_flag TYPE i iv_b LIKE flag. ENDINTERFACE.`, cnt: 0},
  {abap: `FORM foo USING pv_a TYPE abap_bool pv_b TYPE ty_flag. ENDFORM.`, cnt: 0},
];

testRule(tests, PreferAbapBool);

const pseudoTests = [
  {abap: `DATA foo TYPE xfeld. "#EC PREFER_ABAP_BOOL`, cnt: 0},
  {abap: `DATA foo TYPE xfeld. "#ec prefer_abap_bool`, cnt: 0},
  {abap: `DATA: foo TYPE xfeld, "#EC PREFER_ABAP_BOOL
                bar TYPE xfeld.`, cnt: 1},
  {abap: `DATA foo TYPE xfeld. "#EC PREFER_ABAP_BOOL
          DATA bar TYPE flag.`, cnt: 1},
  {abap: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE flag. "#EC PREFER_ABAP_BOOL
          ENDINTERFACE.`, cnt: 0},
  {abap: `FORM foo USING pv_a TYPE flag. "#EC PREFER_ABAP_BOOL
          ENDFORM.`, cnt: 0},
  {abap: `DATA foo TYPE xfeld. "#EC NEEDED`, cnt: 1},
];

testRule(pseudoTests, PreferAbapBool, undefined, "prefer_abap_bool, pseudo comment");

const defaultConfigTests = [
  {abap: `DATA foo TYPE boolean.`, cnt: 0},
  {abap: `DATA foo TYPE xsdboolean.`, cnt: 0},
];

testRule(defaultConfigTests, PreferAbapBool, undefined, "prefer_abap_bool, default types");

const typesConfig = {types: ["XFELD", "SAP_BOOL", "BOOLE_D", "FLAG", "BOOLEAN", "xsdboolean"]};
const typesTests = [
  {abap: `DATA foo TYPE boolean.`, cnt: 1},
  {abap: `DATA foo TYPE xsdboolean.`, cnt: 1},
  {abap: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE boolean. ENDINTERFACE.`, cnt: 1},
  {abap: `DATA foo TYPE xfeld.`, cnt: 1},
  {abap: `DATA foo TYPE ty_boolean.`, cnt: 0},
  {abap: `DATA foo TYPE zif_x=>boolean.`, cnt: 0},
  {abap: `DATA foo TYPE boolean. "#EC PREFER_ABAP_BOOL`, cnt: 0},
];

testRule(typesTests, PreferAbapBool, typesConfig, "prefer_abap_bool, configured types");

testRule([
  {abap: `DATA foo TYPE xfeld.`, cnt: 0},
  {abap: `DATA foo TYPE boolean.`, cnt: 1},
], PreferAbapBool, {types: ["BOOLEAN"]}, "prefer_abap_bool, replaced type list");

testRule([
  {abap: `DATA foo TYPE xfeld.`, cnt: 1},
  {abap: `DATA foo TYPE boolean.`, cnt: 0},
], PreferAbapBool, {severity: "Error"}, "prefer_abap_bool, config without types");

describe("prefer_abap_bool, quick fix only for the default types", () => {
  function firstIssue(abap: string) {
    const reg = new Registry().addFile(new MemoryFile("zfoo.prog.abap", abap)).parse();
    const rule = new PreferAbapBool();
    rule.setConfig(typesConfig as any);
    const issues = rule.initialize(reg).run(reg.getFirstObject()!);
    expect(issues.length).to.equal(1);
    return issues[0];
  }

  it("added type, no fix", () => {
    expect(firstIssue(`DATA foo TYPE xsdboolean.`).getDefaultFix()).to.equal(undefined);
  });

  it("default type, fix", () => {
    expect(firstIssue(`DATA foo TYPE flag.`).getDefaultFix()).to.not.equal(undefined);
  });
});

const fixTests = [
  {input: `DATA foo TYPE xfeld.`, output: `DATA foo TYPE abap_bool.`},
  {input: `DATA foo TYPE XFELD.`, output: `DATA foo TYPE abap_bool.`},
  {
    input: `CLASS lcl DEFINITION. PUBLIC SECTION. CLASS-DATA foo TYPE sap_bool. ENDCLASS. CLASS lcl IMPLEMENTATION. ENDCLASS.`,
    output: `CLASS lcl DEFINITION. PUBLIC SECTION. CLASS-DATA foo TYPE abap_bool. ENDCLASS. CLASS lcl IMPLEMENTATION. ENDCLASS.`,
  },
  {input: `CONSTANTS c TYPE boole_d VALUE 'X'.`, output: `CONSTANTS c TYPE abap_bool VALUE 'X'.`},
  {input: `TYPES ty TYPE flag.`, output: `TYPES ty TYPE abap_bool.`},
  {input: `FIELD-SYMBOLS <fs> TYPE xfeld.`, output: `FIELD-SYMBOLS <fs> TYPE abap_bool.`},
  {
    input: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE flag. ENDINTERFACE.`,
    output: `INTERFACE lif. METHODS m IMPORTING iv_a TYPE abap_bool. ENDINTERFACE.`,
  },
  {
    input: `INTERFACE lif. CLASS-METHODS s RETURNING VALUE(rv) TYPE xfeld. ENDINTERFACE.`,
    output: `INTERFACE lif. CLASS-METHODS s RETURNING VALUE(rv) TYPE abap_bool. ENDINTERFACE.`,
  },
  {input: `FORM foo USING pv_a TYPE flag. ENDFORM.`, output: `FORM foo USING pv_a TYPE abap_bool. ENDFORM.`},
];

testRuleFix(fixTests, PreferAbapBool);
