import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "CONSTANTS c_cluster_type TYPE c VALUE 'C'.",
  "constants lc_empty type string value is initial.",
  "constants c_oo_class(7)      VALUE 'foobar'.",
  "constants /foo/bar type string value 'val'.",
  "CONSTANTS $blah TYPE syst-msgty VALUE 'I'.",
  "CONSTANTS lc_foo TYPE string VALUE `foo` & `bar`.",
  "CONSTANTS id1 TYPE x LENGTH 2 VALUE '1122'.",
  "CONSTANTS id2 VALUE '1122' TYPE x LENGTH 2.",
  "CONSTANTS id3 VALUE '1122' LENGTH 2 TYPE x.",
  "CONSTANTS lc_price TYPE p DECIMALS 4 VALUE '0.01'.",
  "CONSTANTS lc_price TYPE p LENGTH 8 DECIMALS k4 VALUE '0.01'.",
  "CONSTANTS lcv_foo TYPE string VALUE `a` & `b` & `c` & `d` & `e`.",
  "CONSTANTS lcv_foo TYPE string VALUE `a` & `b`.",
  "CONSTANTS lcv_foo TYPE c LENGTH '1' & '2' VALUE 'A'.",
  "CONSTANTS lc_text TYPE c LENGTH 20 VALUE 'first ' & 'second'(w01).",
  "CONSTANTS lc_text TYPE c LENGTH 20 VALUE 'first'(w01) & ' second'.",
  "CONSTANTS lcv_foo TYPE string VALUE 'a' & 'b' & 'c' & 'd' & 'e'.",
  "CONSTANTS foo-bar TYPE c VALUE '1'.",
  "CONSTANTS a TYPE STANDARD TABLE OF i WITH EMPTY KEY VALUE IS INITIAL.",
  "CONSTANTS a TYPE TABLE OF i VALUE IS INITIAL.",
  "CONSTANTS a TYPE HASHED TABLE OF i WITH UNIQUE KEY table_line VALUE IS INITIAL.",
  "CONSTANTS a TYPE RANGE OF i VALUE IS INITIAL.",
  "CONSTANTS a LIKE TABLE OF v INITIAL SIZE 5 VALUE IS INITIAL.",
  "CONSTANTS a TYPE STANDARD TABLE OF i WITH DEFAULT KEY INITIAL SIZE 5 VALUE IS INITIAL.",
  "CONSTANTS a TYPE STANDARD TABLE OF i VALUE IS INITIAL WITH EMPTY KEY.",
  "CONSTANTS a TYPE STANDARD TABLE OF i VALUE IS INITIAL INITIAL SIZE 5.",
  "CONSTANTS a LIKE STANDARD TABLE OF v VALUE IS INITIAL WITH EMPTY KEY.",
  "CONSTANTS a TYPE RANGE OF i VALUE IS INITIAL INITIAL SIZE 5.",
  "CONSTANTS foo TYPE c LENGTH 1 VALUE '1' %_PREDEFINED.",
];

statementType(tests, "CONSTANT", Statements.Constant);

statementExpectFail([
  "CONSTANTS lc_text TYPE c LENGTH 20 VALUE 'first ' & lv_text(w01).",
  "CONSTANTS lc_text TYPE c LENGTH 20 VALUE 'first ' & 'second'(w01.",
  "CONSTANTS c TYPE i VALUE - 1.",
], "CONSTANT");
