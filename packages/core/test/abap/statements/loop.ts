import {Release, LanguageVersion} from "../../../src/version";
import {statementExpectFail, statementType, statementVersion, statementVersionOk, statementVersionFail} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";


const tests = [
  "loop at foo.",
  "loop at foo into bar.",
  "LOOP AT lt_lines ASSIGNING <ls_line>.",
  "LOOP AT lt_branches FROM 1 ASSIGNING <ls_branch>.",
  "LOOP AT mt_diff TRANSPORTING NO FIELDS.",
  "LOOP AT mt_diff TRANSPORTING NO FIELDS WHERE foo = bar.",
  "LOOP AT it_methods ASSIGNING <ls_method2> FROM lv_index.",
  "LOOP AT it_tokens ASSIGNING <ls_token> FROM sdf TO to.",
  "LOOP AT lt_lines ASSIGNING <ls_line> WHERE moo = boo.",
  "LOOP AT it_order REFERENCE INTO foo.",
  "LOOP AT lt_catalog INTO ls_component USING KEY is_key WHERE is_key = abap_true.",
  "LOOP AT lt_lines INTO ls_line WHERE NOT NOT moo = boo.",
  "LOOP AT lt_lines INTO ls_line WHERE NOT NOT NOT moo = boo.",
  "LOOP AT lt_lines INTO ls_line WHERE NOT NOT ( moo = boo OR foo = bar ).",
  "loop at it_foo assigning <bar> casting.",
  "loop at lt_data into <ls_data> where (condition).",
  "LOOP AT itab INTO wa GROUP BY wa-column.",
  "LOOP AT GROUP group INTO member.",
  "LOOP AT itab INTO DATA(wa) GROUP BY ( sy-tabix - 1 ) DIV n + 1.",
  "LOOP AT <tab> ASSIGNING <data> USING KEY (lv_name) WHERE (lv_where).",
  "LOOP AT lt_compiler INTO ls_compiler WHERE statement->source_info->name = lv_include.",
  "LOOP AT list INTO DATA(item) GROUP BY item-type INTO DATA(type).",
  "LOOP AT lt_tab INTO DATA(dat) GROUP BY ( model = bar ) ASSIGNING FIELD-SYMBOL(<fs>).",
  "loop at table assigning field-symbol(<fs>) group by field ascending assigning field-symbol(<tar>).",
  "LOOP AT mt_data ASSIGNING <ls_dummy> GROUP BY <ls_dummy>-abc WITHOUT MEMBERS INTO lv_def.",
  "LOOP AT mt_out ASSIGNING FIELD-SYMBOL(<ls_out>) GROUP BY ( d = <ls_out>-d group_size = GROUP SIZE ) REFERENCE INTO DATA(lr_group).",
  "LOOP AT tab ASSIGNING FIELD-SYMBOL(<fs>) WHERE field IS NOT INITIAL.",
  "LOOP AT tab ASSIGNING FIELD-SYMBOL(<fs>) WHERE field IS NOT INITIAL GROUP BY <fs>-key.",
  "LOOP AT tab WHERE ( field EQ 'B' ).",
  "LOOP AT tab WHERE ( field EQ 'B').",
  `LOOP AT initial_numbers INTO DATA(initial_number)
    GROUP BY ( group  = initial_number-group
               size  = GROUP SIZE
               index = GROUP INDEX )
    ASCENDING
    ASSIGNING FIELD-SYMBOL(<group>).`,
  "LOOP AT findings ASSIGNING FIELD-SYMBOL(<finding>) STEP -1.",
  "LOOP AT tab INTO DATA(r) GROUP BY r-k DESCENDING INTO DATA(g).",
  "LOOP AT tab ASSIGNING FIELD-SYMBOL(<r>) GROUP BY ( k = <r>-k ) DESCENDING WITHOUT MEMBERS REFERENCE INTO DATA(gref).",
  "LOOP AT tab INTO DATA(t) GROUP BY t-k ASCENDING AS TEXT INTO DATA(gt).",
  "LOOP AT tab INTO DATA(t) GROUP BY t-k DESCENDING AS TEXT.",
];

statementType(tests, "LOOP", Statements.Loop);

const versions = [
  {abap: "LOOP AT lt_packages ASSIGNING FIELD-SYMBOL(<package>).", rel: Release.v740sp02},
  {abap: "LOOP AT hierarchy ASSIGNING <h> GROUP BY ( parent = <h>-parent ).", rel: Release.v740sp08},
  {abap: "LOOP AT lo_dot->get_data( )-ignore INTO lv_ignore.", rel: Release.v740sp02},
  {abap: "LOOP AT itab ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
  {abap: "LOOP AT itab ASSIGNING <fs> ELSE UNASSIGN WHERE k = 1.", rel: Release.v757},
  {abap: "LOOP AT itab ASSIGNING <fs> CASTING ELSE UNASSIGN.", rel: Release.v757},
  {abap: "LOOP AT itab INTO wa WHERE k = 1 EQUIV n = 2.", rel: Release.v702},
];

statementVersion(versions, "LOOP", Statements.Loop);

const versionsOk = [
  {abap: "LOOP AT table[] INTO bar.", rel: Release.v702},
];

statementVersionOk(versionsOk, "LOOP, 702", Statements.Loop);

statementVersionFail([
  {abap: "LOOP AT lt_tab ASSIGNING <fs> WHERE (lv_where).", rel: Release.Newest, langVer: LanguageVersion.KeyUser},
], "LOOP dynamic WHERE not allowed in KeyUser");

statementExpectFail([
  "LOOP AT itab ASSIGNING <fs> WHERE k = 1 ELSE UNASSIGN.",
  "LOOP AT itab INTO wa ELSE UNASSIGN.",
  "LOOP AT itab INTO wa WHERE k = 1 EQUIV n = 2 EQUIV n = 3.",
  "LOOP AT itab INTO wa WHERE k = 1 EQUIV.",
], "LOOP");
