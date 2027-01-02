import {Release} from "../../../src/version";
import {statementExpectFail, statementType, statementVersion} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  "modify lt_table index sy-index from item.",
  "MODIFY lt_table INDEX SY-TABIX.",
  "modify lt_table.",
  "MODIFY TABLE mt_map FROM ls_map.",
  "MODIFY lt_table TRANSPORTING field WHERE foo NE foo.",
  "MODIFY lt_table TRANSPORTING field WHERE NOT NOT foo = bar.",
  "MODIFY lt_table INDEX sy-tabix TRANSPORTING node_id.",
  "MODIFY lt_table FROM ls_data TRANSPORTING field.",
  "modify lt_bar from ls_moo index lv_index transporting field1 field2.",
  "MODIFY lt_table FROM ls_data INDEX SY-TABIX TRANSPORTING field.",
  "modify lt_table from ls_values transporting field where fieldname = 'FOO'.",
  "MODIFY gt_alv FROM ls_alv INDEX ls_rows-index.",
  "MODIFY ct_col INDEX sy-tabix FROM ls_col TRANSPORTING field.",
  "modify ct_data from <ls_data> transporting (name).",
  "MODIFY ct_data TRANSPORTING field.",
  "MODIFY TABLE me->properties FROM prop TRANSPORTING text.",
  "MODIFY lt_tab FROM <data> INDEX sy-tabix ASSIGNING <fs>.",
  "MODIFY ct_data FROM <ls_data> TRANSPORTING (b1) (b2).",
  "MODIFY TABLE lt_obj FROM ls_obj TRANSPORTING foo-bar type.",
  "MODIFY TABLE <ls_transport>-import_info FROM VALUE #( system = <ls_info>-system ).",
  "MODIFY TABLE <ls_transport>-import_info FROM VALUE #( system = <ls_info>-system ) USING KEY unique.",
  "MODIFY <lt_tab> FROM <lt_source>.",
  "MODIFY shlp-fielddescr FROM wa TRANSPORTING mask+4(1) WHERE fieldname = 'FOO'.",
  "MODIFY sdfsd INDEX sy-tabix USING KEY key FROM ls_sdf TRANSPORTING tra.",
  "MODIFY itab INDEX 1 USING KEY s FROM wa.",
  "MODIFY itab INDEX 1 USING KEY (lv_key) FROM wa TRANSPORTING flag.",
  "MODIFY itab USING KEY s INDEX 1 FROM wa TRANSPORTING flag.",
  "MODIFY itab USING KEY loop_key FROM wa TRANSPORTING flag.",
  `MODIFY sdf FROM sdsf USING KEY loop_key TRANSPORTING sort.`,
  `MODIFY TABLE tab USING KEY primary_key FROM foo.`,
  `MODIFY lt_rows FROM VALUE #( )
           TRANSPORTING field1 field2 field3 field4
           WHERE key1 = ls_row-key1
             AND key2 = ls_row-key2
             AND key3 = ls_row-key3.`,
  `MODIFY itab FROM wa INDEX idx USING KEY (lv_key) TRANSPORTING flag.`,
  `MODIFY itab FROM wa USING KEY ('PRIMARY_KEY') TRANSPORTING flag.`,
  "MODIFY TABLE itab FROM wa REFERENCE INTO ref.",
  "MODIFY itab FROM wa INDEX 1 REFERENCE INTO DATA(ref).",
  "MODIFY itab FROM wa ASSIGNING <fs> INDEX 1.",
  "MODIFY itab FROM wa REFERENCE INTO ref INDEX 1.",
  "MODIFY itab FROM wa INDEX 1 ASSIGNING <fs> TRANSPORTING n.",
  "MODIFY itab INDEX 1 ASSIGNING <fs> FROM wa.",
  "MODIFY itab INDEX 1 FROM wa ASSIGNING <fs>.",
  "MODIFY TABLE itab FROM wa ASSIGNING <fs> TRANSPORTING n.",
  "MODIFY TABLE itab FROM wa REFERENCE INTO ref TRANSPORTING n.",
  "MODIFY itab FROM wa TRANSPORTING n ASSIGNING FIELD-SYMBOL(<fs>) WHERE n > 0.",
  "MODIFY itab FROM wa TRANSPORTING n m REFERENCE INTO ref WHERE n > 0.",
];

statementType(tests, "MODIFY", Statements.ModifyInternal);

statementVersion([
  {abap: "MODIFY TABLE itab FROM wa ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
  {abap: "MODIFY itab FROM wa INDEX 1 ASSIGNING <fs> ELSE UNASSIGN.", rel: Release.v757},
  {abap: "MODIFY itab FROM wa ASSIGNING <fs> ELSE UNASSIGN INDEX 1.", rel: Release.v757},
], "MODIFY", Statements.ModifyInternal);

statementExpectFail([
  `MODIFY itab INDEX idx USING KEY FROM wa.`,
  `MODIFY itab FROM wa INDEX idx USING KEY TRANSPORTING flag.`,
  `MODIFY itab FROM wa INDEX idx USING KEY (lv_key TRANSPORTING flag.`,
  `MODIFY itab FROM wa TRANSPORTING n WHERE n = 1 ASSIGNING <fs>.`,
  `MODIFY itab FROM wa ASSIGNING <fs> REFERENCE INTO ref.`,
  `MODIFY itab INDEX 1 ASSIGNING <fs> FROM wa ASSIGNING <fs>.`,
], "MODIFY");