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
];

statementExpectFail(fails, "INTERFACES");
