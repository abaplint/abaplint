import {statementType, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Release, LanguageVersion} from "../../../src";

const tests = [
  "FIELD sdfds MODULE sdfs ON INPUT.",
  "FIELD sdfds MODULE sdfs.",
  "field go->gv module sdfsd on request.",
  "field foo-bar.", // used in CHAINs
  "FIELD foo-bar MODULE check_matnr ON CHAIN-REQUEST.",
  `FIELD foo-bar WITH bar-moo.`,
  `FIELD foo-bar WITH '0001'.`,
  `field foo-bar select * from ztab
                        where field = foo-bar into result
                        whenever not found
                        send errormessage.`,
  `FIELD foo-bar MODULE moo AT CURSOR-SELECTION.`,
  `FIELD MARC-WERKS SELECT * FROM T001W WHERE WERKS = MARC-WERKS.`,
  `field foo-bar select * from t001
                       where bukrs = foo-bar into t001
                       whenever not found
                       send errormessage.`,
  `FIELD foo-bar MODULE modulename ON CHAIN-INPUT.`,
  // yea, well, apparently this is valid too:
  `FIELD foo-bar ON REQUEST MODULE fill_table.`,
  `FIELD gs_data-sofen VALUES ('A', 'B', 'C').`,
  `FIELD gs_data-meins VALUES ('KG ','G  ') ON REQUEST.`,
  `FIELD gs_data-meins VALUES (NOT 'A', BETWEEN 'B' AND 'D', NOT BETWEEN 'X' AND 'Z').`,
  `FIELD gs_data-lgort SELECT * FROM t001l WHERE werks = gs_data-werks AND lgort = gs_data-lgort ON REQUEST.`,
  `FIELD gs_data-dest SELECT * FROM tsp03 WHERE padest = gs_data-dest
    WHENEVER NOT FOUND SEND ERRORMESSAGE ON INPUT.`,
  `FIELD gs_data-prio ON INPUT SELECT * FROM zprio WHERE prio = gs_data-prio
    WHENEVER NOT FOUND SEND ERRORMESSAGE.`,
  `FIELD gs_data-prio SELECT * FROM zprio WHERE prio = gs_data-prio
    WHENEVER FOUND SEND WARNING 123 WITH gs_data-prio gs_data-dest.`,
  `FIELD gs_data-modus MODULE get_f1_text WITH '0001'.`,
];

statementType(tests, "FIELD", Statements.Field);

const versionsFail = [
  {abap: `FIELD sdfds MODULE sdfs ON INPUT.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "FIELD");
