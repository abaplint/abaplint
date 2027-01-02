import {Release} from "../../../src/version";
import {statementExpectFail, statementType, statementVersion, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";


const tests = [
  "INSERT INITIAL LINE INTO ct_diff INDEX lv_index.",
  "INSERT INITIAL LINE INTO bar ASSIGNING <sdf> INDEX lv_tabix.",
  "insert initial line into lt_table reference into lr_ref index lv_index.",
  "INSERT INITIAL LINE INTO TABLE tab.",
  "INSERT ls_stage INTO TABLE mt_stage.",
  "INSERT <ls_list>-icfhandler INTO TABLE rt_list.",
  "INSERT lt_table INDEX lv_index.",
  "INSERT ls_font_cache INTO TABLE mth_font_cache ASSIGNING <ls_font_cache>.",
  "INSERT ls_theme INTO _themes_for_templates INDEX 1.",
  "INSERT LINES OF lt_comp INTO TABLE components.",
  "INSERT LINES OF lt_table FROM lv_from TO lv_to INTO TABLE lt_result.",
  "INSERT LINES OF lt_table FROM lv_from INTO TABLE et_merge_table.",
  "INSERT node_tmp INTO TABLE mt_json_tree REFERENCE INTO node_ref.",
  "INSERT TABLE lt_foobar.",
  `INSERT VALUE #(
    tabname        = <ls_f4_group>-tabname
    fieldname      = <ls_f4_group>-fieldname
    f4_definitions = VALUE zdbbr_f4_data_itab( FOR f4 IN GROUP <ls_f4_group> ( f4 ) )
    ) INTO TABLE mt_custom_f4_map.`,
  `INSERT LINES OF sorted_scores TO hits INTO TABLE result.`,
  "INSERT row INTO tab INDEX 1 ASSIGNING <fs>.",
  "INSERT row INTO tab ASSIGNING <fs> INDEX 1.",
  "INSERT str INTO tab.",
  "INSERT tab INDEX 1.",
  "INSERT tab INDEX 1 ASSIGNING <fs>.",
  "INSERT tab ASSIGNING <fs> INDEX 1.",
  "INSERT LINES OF tab TO 2 FROM 1 INTO TABLE tab.", // yea, this is valid, TO FROM
  "INSERT LINES OF jtab FROM 2 STEP 2 INTO itab INDEX 1.",
  "INSERT LINES OF jtab STEP 2 INTO TABLE itab.",
  "INSERT LINES OF jtab FROM 1 TO 5 STEP 2 INTO TABLE itab.",
  "INSERT LINES OF jtab USING KEY sec INTO TABLE itab.",
  "INSERT LINES OF jtab STEP 2 USING KEY (name) INTO itab INDEX 1.",
  "INSERT LINES OF jtab USING KEY sec FROM 1 TO 5 STEP 2 INTO TABLE itab.",
  "INSERT LINES OF jtab TO 5 USING KEY (name) STEP 2 FROM 1 INTO TABLE itab.",
];

statementType(tests, "INSERT", Statements.InsertInternal);

const toFail = [
  "INSERT row REFERENCE INTO ref INTO table tab.",
  "INSERT ls_copy INTO TABLE ms_spec-components-schemas INDEX 1.",
  "INSERT row INTO TABLE tab REFERENCE INTO ref ASSIGNING <fs>.",
  "INSERT row INTO tab REFERENCE INTO ref ASSIGNING <fs>.",
//  "INSERT row INDEX 1 INTO tab.",
  "INSERT row ASSIGNING <fs> INTO table tab.",
];
statementExpectFail(toFail, "INSERT");

const versions = [
  {abap: "INSERT NEW zcl_foobar( ) INTO TABLE lt_tab ASSIGNING FIELD-SYMBOL(<fs>).", rel: Release.v740sp02},
  {abap: "insert |field_more| into table ls_result-struc_data-field_more.", rel: Release.v740sp02},
  {abap: "INSERT wa INTO TABLE itab ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
  {abap: "INSERT 1 INTO itab INDEX 1 ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
];

statementVersion(versions, "INSERT internal", Statements.InsertInternal);

const ok = [
  {abap: "INSERT ls_node INTO TABLE mr_dest_tree->*.", rel: Release.v702},
];

statementVersionOk(ok, "INSERT internal", Statements.InsertInternal);

const versionsFail = [
  {abap: "insert |field_more| into table ls_result-struc_data-field_more.", rel: Release.v702},
  {abap: "INSERT LINES OF jtab STEP 2 INTO TABLE itab.", rel: Release.v756},
];

statementVersionFail(versionsFail, "INSERT internal");