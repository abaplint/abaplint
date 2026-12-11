import {statementType, statementExpectFail, statementVersionFail, statementVersionOk} from "../_utils";
import {Release, Version} from "../../../src/version";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  `READ ENTITIES OF zi_foo IN LOCAL MODE
    ENTITY ent
    FIELDS ( field ) WITH CORRESPONDING #( keys )
    RESULT DATA(res).`,

  `READ ENTITIES OF sdf IN LOCAL MODE
    ENTITY reqe
      FIELDS ( foo bar )
      WITH CORRESPONDING #( keys )
    RESULT DATA(res)
    FAILED DATA(failed)
    REPORTED DATA(reported).`,

  `READ ENTITIES OF sdf IN LOCAL MODE
      ENTITY ent BY \\_acc
        FIELDS ( field )
        WITH CORRESPONDING #( keys )
    RESULT DATA(tr)
    LINK DATA(link)
    FAILED DATA(failed)
    REPORTED DATA(reported).`,

  `READ ENTITIES OF /foo/bar IN LOCAL MODE
     ENTITY ent
     FIELDS ( aedat )
     WITH CORRESPONDING #( keys )
     RESULT DATA(lt_dat)
     FAILED DATA(lt_failed).`,

  `READ ENTITIES OF /foo/bar IN LOCAL MODE
    ENTITY ent
    FROM VALUE #(
      FOR <key> IN keys (
        %key = <key>
        control = VALUE #( sdf = if_abap_behv=>mk-on ) ) )
      RESULT DATA(lt_tab).`,

  `READ ENTITIES OF /foo/bar
    ENTITY ent
    FIELDS ( field )
    WITH CORRESPONDING #( tab )
    RESULT DATA(lt_dat)
    FAILED DATA(lt_failed).`,

  `READ ENTITIES OF /foo/bar
    ENTITY ent
    ALL FIELDS WITH VALUE #( ( sdf = '123' ) )
    RESULT DATA(lt_tab)
    FAILED DATA(lt_failed)
    REPORTED DATA(lt_reported).`,

  `READ ENTITIES OF ZDMO_R_RAPG_ProjectTP
    IN LOCAL MODE ENTITY Node BY \\_Project
    FROM CORRESPONDING #( rapbo_nodes )
    LINK DATA(rapbo_nodes_links).`,

  `READ ENTITIES OF /DMO/FSA_R_RootTP
      ENTITY Root
        FIELDS ( StringProperty ) WITH CORRESPONDING #( keys )
        RESULT DATA(roots)
      ENTITY Root BY \\_Child
        ALL FIELDS WITH CORRESPONDING #( keys )
        RESULT DATA(children)
      FAILED DATA(read_failed).`,

  `READ ENTITIES OF /foo/i_bar IN LOCAL MODE
     ENTITY /foo/i_bar
     FIELDS ( field1 field2 )
     WITH CORRESPONDING #( keys )
     RESULT DATA(tab).`,

  `READ ENTITY /foo/bar\\\\moo FROM VALUE #( )
    RESULT DATA(lt_ratio_result).`,

  `READ ENTITY IN LOCAL MODE /foo/bar\\\\TRange
       ALL FIELDS
       WITH CORRESPONDING #( keys )
       RESULT DATA(lt_records).`,

  `READ ENTITY /foo/bar
          FIELDS ( moo ) WITH lt_struct
          RESULT DATA(lt_result)
          FAILED DATA(lt_failed).`,

  `READ ENTITY IN LOCAL MODE /foo/bar\\\\sfsdf
     ALL FIELDS
     WITH VALUE #( )
     RESULT    DATA(lt_assign)
     FAILED    failed
     REPORTED  reported.`,

  `read entity in local mode /foo/bar\\\\moo
        by \\_foosub
           fields ( foo bar )
           with value #( )
           result    data(result).`,

  `read entities of /foo/bar
      entity ename
      all fields with tabbb
      result lt_res
      reported data(lt_reported)
      failed data(lt_failed).`,

  `read entity in local mode /foo/bar\\\\sub
                all fields with value #( ) result data(lt_assumption)
      by \\_bus all fields with value #( ) result data(lt_bus)
      by \\_car all fields with value #( ) result data(lt_car).`,

  `read entities of /foo/bar in local mode
      entity theName
             all fields
               with value #( )
             result data(lt_res1)

       by \\_bar
        fields ( field1 field2 )
            with value #( )
        result data(lt_res2)

       failed failed
       reported reported.`,

  `READ ENTITIES OF i_journalentrytp
     ENTITY JournalEntry
     EXECUTE Validate
     FROM lt_param
     RESULT lt_val_res
     FAILED ls_val_failed
     REPORTED ls_val_reported.`,

  `READ ENTITIES OPERATIONS op_tab.`,

  `READ ENTITIES PRIVILEGED OPERATIONS op_tab.`,

  `READ ENTITIES FORWARDING PRIVILEGED OPERATIONS op_tab.`,
];

statementType(tests, "READ ENTITIES", Statements.ReadEntities);

statementExpectFail([
  "READ ENTITIES FORWARDING OPERATIONS op_tab.",
], "READ ENTITIES incomplete forwarding privilege");

statementVersionOk([
  {abap: "READ ENTITIES FORWARDING PRIVILEGED OPERATIONS op_tab.", rel: Release.v912},
], "READ ENTITIES FORWARDING PRIVILEGED", Statements.ReadEntities);

statementVersionFail([
  {abap: "READ ENTITIES FORWARDING PRIVILEGED OPERATIONS op_tab.", rel: Release.v796},
], "READ ENTITIES FORWARDING PRIVILEGED before v912");

statementVersionOk([
  {abap: `READ ENTITIES OF zi_foo IN LOCAL MODE
    ENTITY ent
    FIELDS ( field ) WITH CORRESPONDING #( keys )
    RESULT DATA(res).`, rel: Version.OpenABAP},
], "READ ENTITIES", Statements.ReadEntities);
