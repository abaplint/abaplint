import {Release} from "../../../src/version";
import {statementType, statementVersion, statementExpectFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";


const tests = [
  "INTERFACES lif_gui_page ABSTRACT METHODS render.",
  "INTERFACES zif_foo PARTIALLY IMPLEMENTED.",
  "interfaces zif_foo all methods abstract.",
  "interfaces zif_foo abstract methods ACTIVATE DEACTIVATE.",
  "interfaces zif_foo data values HEIGHT = 100 WIDTH = 100.",
  "INTERFACES lif DATA VALUES n = -1 c = 'a' & 'b' lia~d = lcl=>co e = lcl=>struc-f g = co h = ref->co.",
  "INTERFACES lif ABSTRACT METHODS m DATA VALUES n = 1.",
  "INTERFACES zif_alog_logger FINAL METHODS entry.",
  "interfaces zif_foo all methods final.",
  "INTERFACES lif ALL METHODS ABSTRACT DATA VALUES n = 1.",
  "INTERFACES lif ALL METHODS FINAL DATA VALUES n = 1.",
  "INTERFACES lif PARTIALLY IMPLEMENTED DATA VALUES n = 1.",
];

statementType(tests, "INTERFACES", Statements.InterfaceDef);

const versions = [
  {abap: "INTERFACES zif_foo PARTIALLY IMPLEMENTED.", rel: Release.v740sp02},
];

statementVersion(versions, "INTERFACES", Statements.InterfaceDef);

const fails = [
  "INTERFACES lif DATA VALUES.",
  "INTERFACES lif DATA VALUES n = 1 + 1.",
  "INTERFACES lif DATA VALUES n = ( 1 ).",
  "INTERFACES lif DATA VALUES n = |1|.",
  "INTERFACES lif DATA VALUES n = abs( 1 ).",
  "INTERFACES lif DATA VALUES n = CONV i( 1 ).",
  "INTERFACES lif DATA VALUES n = VALUE #( ).",
  "INTERFACES lif DATA VALUES n = 'a' && 'b'.",
  "INTERFACES lif DATA VALUES n = IS INITIAL.",
  "INTERFACES lif DATA VALUES n IS INITIAL.",
  "INTERFACES lif DATA VALUES st-a = 1.",
  "INTERFACES lif DATA VALUES n = co+1(2).",
  "INTERFACES lif DATA VALUES n = 1 ALL METHODS ABSTRACT.",
  "INTERFACES lif DATA VALUES n = 1 ALL METHODS FINAL.",
  "INTERFACES lif DATA VALUES n = 1 PARTIALLY IMPLEMENTED.",
  "INTERFACES lif DATA VALUES n = 1 DATA VALUES n2 = 2.",
  "INTERFACES lif DATA VALUES n = 1 ABSTRACT METHODS m DATA VALUES n2 = 2.",
  "INTERFACES lif DATA VALUES n = 1 ABSTRACT METHODS.",
  "INTERFACES lif DATA VALUES n = 1 FINAL METHODS.",
  "INTERFACES lif DATA VALUES ABSTRACT METHODS m.",
  "INTERFACES lif ALL METHODS ABSTRACT ABSTRACT METHODS m.",
  "INTERFACES lif ALL METHODS ABSTRACT FINAL METHODS m.",
  "INTERFACES lif ALL METHODS ABSTRACT ALL METHODS FINAL.",
  "INTERFACES lif ABSTRACT METHODS.",
];

statementExpectFail(fails, "INTERFACES");
