import {statementType, statementExpectFail, statementVersionOk} from "../_utils";
import {Version} from "../../../src/version";
import * as Statements from "../../../src/abap/2_statements/statements";

const tests = [
  `MODIFY ENTITIES OF zi_foobar
  ENTITY ent
  UPDATE SET FIELDS WITH VALUE #( ( foo = 'bar' ) )
  FAILED DATA(failed)
  REPORTED DATA(reported).`,

  `MODIFY ENTITIES OF a_product_2 PRIVILEGED
    ENTITY ProductPlantSupplyPlanning
      UPDATE SET FIELDS WITH lt_update
    FAILED DATA(ls_failed)
    REPORTED DATA(ls_reported).`,

  `MODIFY ENTITIES OF foo
  ENTITY bar
  CREATE FIELDS ( fielda fieldb ) WITH create
  FAILED DATA(failed_modify)
  REPORTED DATA(reported_modify).`,

  `MODIFY ENTITIES OF sdf
  ENTITY ent
    CREATE AUTO FILL CID FIELDS ( field1 field2 ) WITH create
  MAPPED DATA(mapped)
  REPORTED DATA(reported)
  FAILED DATA(failed).`,

  `MODIFY ENTITIES OF bar
    ENTITY ent
    UPDATE FIELDS ( field )
    WITH sdfsdf
    FAILED DATA(failed)
    REPORTED DATA(reported).`,

  `MODIFY ENTITIES OF sdf
    ENTITY ent DELETE FROM bar
    FAILED DATA(failed)
    REPORTED DATA(reported).`,

  `MODIFY ENTITIES OF sdf IN LOCAL MODE
    ENTITY ent
    EXECUTE blah FROM val
    RESULT DATA(result)
    FAILED DATA(failed).`,

  `MODIFY ENTITIES OF /foo/bar IN LOCAL MODE
    ENTITY ent
    UPDATE SET FIELDS WITH VALUE #( FOR key IN lt_dat ( %key = key-%key
                                                        aenam = lv_user
                                                        aedat = lv_dt ) )
    FAILED lt_failed.`,

  `MODIFY ENTITIES OF /foo/bar
    ENTITY ent
    CREATE SET FIELDS WITH CORRESPONDING #( tab EXCEPT foo bar )
    REPORTED DATA(lt_dat)
    MAPPED DATA(lt_map)
    FAILED DATA(lt_failed).`,

  `MODIFY ENTITIES OF /DMO/FSA_R_RootTP IN LOCAL MODE ENTITY Root
    EXECUTE calcTotalPieces FROM CORRESPONDING #( roots ).`,

  `MODIFY ENTITY ZDMO_R_RAPG_ProjectTP
    EXECUTE Activate
    FROM VALUE #( ( %key-RapboUUID = my_rapnodeuuid ) )
    MAPPED DATA(mapped_active)
    FAILED DATA(failed_active)
    REPORTED DATA(reported_active).`,

  `MODIFY ENTITIES OF zfoobar IN LOCAL MODE
    ENTITY Project
      UPDATE FIELDS (
                      boname
                      ADTLink
                      SAPObjectType
                     ) WITH update_bo
    ENTITY Node
      UPDATE FIELDS (
                      parententityname
                      cdsiview
                      SAPObjectType
                      ) WITH update
    REPORTED DATA(update_reported).`,

  `MODIFY ENTITIES OF /DMO/FSA_R_RootTP IN LOCAL MODE
      ENTITY Root
        CREATE
          FROM lt_root_create
        CREATE BY \\_Child
          FROM lt_child_create
        CREATE BY \\_Chart
          AUTO FILL CID WITH lt_chart_create
      ENTITY Child
        CREATE BY \\_Grandchild
          AUTO FILL CID WITH lt_grandchild_create
      MAPPED mapped
      REPORTED reported
      FAILED failed.`,

  `MODIFY AUGMENTING ENTITIES OF ZACB_I_Label_S
      ENTITY Label
        CREATE BY \\_LabelText
        FROM text_for_new_entity
        RELATING TO entities_create BY relates_create.`,

  `MODIFY AUGMENTING ENTITIES OF ZACB_I_Label_S
          ENTITY LabelText
            UPDATE FROM text_update
            RELATING TO entities_update BY relates_update.`,

  `modify entities of /foo/bar entity SubHe update from lt_hdr_read.`,

  `modify entity in local mode /foo/bar\\\\SubHeader
      execute create
      from value #( ).`,

  `modify entity /foo/bar
      create from lt_create
      failed data(ls_failed)
      mapped data(ls_mapped)
      reported data(ls_reported).`,

  `modify entity /foo/bar\\\\boo update from lt_upd_week.`,

  `modify entity /foo/bvar create from lt_create.`,

  `MODIFY ENTITY /foo/bar DELETE FROM tab
      MAPPED DATA(mapped)
      REPORTED DATA(reported)
      FAILED DATA(failed).`,

  `MODIFY ENTITY /foo/bar\\\\Header
                 CREATE
                   FIELDS ( foo bar )
                   WITH lt_summary_header
                 CREATE BY \\_SummaryItems
                   FIELDS ( foo bar )
                   WITH lt_summary_detail
                 MAPPED ls_summary_mapped
                 FAILED ls_summary_failed
                 REPORTED ls_summary_reported.`,

  `modify entity in local mode /foo/bar\\\\moo
     update
     fields ( bar ) with lt
     failed   ftab
     reported rtab.`,

  `modify entities of /foo/bar in local mode
        entity /foo/bar
             create by \\_ref
             fields ( field bar foo )
               with tab
        mapped data(lt_mapped)
        failed data(lt_failed)
        reported data(lt_reported).`,

  `modify entity in local mode /foo/bar\\\\set
          create by \\\_sub
          fields ( foo bar moo )
          with lt
        mapped   map
        failed   fail
        reported reported.`,

  `modify entity in local mode /foo/bar\\\\set
      create fields ( field1 field2 )
      with tab
      failed data(lt_failed).`,

  `modify entity in local mode /foo/bar\\\\moo
    create from lt_bar
    create by \\_sdf from lt_oui
    create by \\_sdf from lt_kklj
    mapped   data(lt_mapped)
    failed   data(lt_failed)
    reported data(lt_reported).`,

  `MODIFY ENTITY  /foo/bar
      UPDATE
      SET FIELDS WITH lt_update
      MAPPED DATA(mapped_resp)
      FAILED DATA(failed_resp)
      REPORTED DATA(reported_resp).`,

  `MODIFY ENTITIES PRIVILEGED OPERATIONS op_tab
      MAPPED DATA(mapped)
      FAILED DATA(failed)
      REPORTED DATA(reported).`,

  `MODIFY ENTITIES FORWARDING PRIVILEGED OPERATIONS op_tab
      FAILED failed.`,

  `MODIFY ENTITIES OF z_i_plan
      ENTITY Plan
        EXECUTE calculate FROM lt_action
          REQUEST ls_request.`,

  `MODIFY ENTITIES OF z_i_travel IN LOCAL MODE
      ENTITY Travel
        CREATE AUTO FILL CID WITH lt_create
      MAPPED DATA(mapped).`,

  `MODIFY ENTITIES OF z_i_travel IN LOCAL MODE
      ENTITY Travel
        CREATE AUTO FILL CID SET FIELDS WITH lt_create
      MAPPED DATA(mapped).`,

  `MODIFY ENTITIES OF z_i_travel IN LOCAL MODE
      ENTITY Travel
        CREATE BY \\_Booking SET FIELDS WITH lt_create
      FAILED DATA(failed).`,

  `MODIFY ENTITIES OF z_i_travel IN LOCAL MODE
      ENTITY Travel
        CREATE BY \\_Booking AUTO FILL CID SET FIELDS WITH lt_create.`,

  `MODIFY ENTITIES OF z_i_travel IN LOCAL MODE
      ENTITY Travel
        CREATE SET FIELDS WITH lt_travel
        CREATE BY \\_Booking AUTO FILL CID FIELDS ( flight_date price ) WITH lt_booking
        UPDATE SET FIELDS WITH lt_update
        DELETE FROM lt_delete
      ENTITY Booking
        UPDATE FIELDS ( price ) WITH lt_price
      FAILED DATA(failed)
      REPORTED DATA(reported).`,

  `MODIFY ENTITIES OF z_i_travel
      ENTITY Travel
        EXECUTE copyTravel AUTO FILL CID WITH lt_copy
      MAPPED DATA(mapped).`,

  `MODIFY ENTITY z_i_travel
      CREATE AUTO FILL CID WITH lt_create
      MAPPED FINAL(mapped).`,

  `MODIFY ENTITY z_i_travel
      CREATE BY \\_Booking AUTO FILL CID FIELDS ( flight_date price ) WITH lt_create
      MAPPED FINAL(mapped).`,

  `MODIFY ENTITY z_i_travel
      CREATE SET FIELDS WITH lt_create
      CREATE BY \\_Booking SET FIELDS WITH lt_booking
      UPDATE SET FIELDS WITH lt_update
      FAILED FINAL(failed)
      REPORTED FINAL(reported).`,

  `MODIFY ENTITY z_i_travel
      CREATE FROM lt_create
      CREATE BY \\_Booking FROM lt_booking
      UPDATE FROM lt_update
      DELETE FROM lt_delete
      FAILED FINAL(failed).`,
];

statementType(tests, "MODIFY ENTITIES", Statements.ModifyEntities);

statementExpectFail([
  `MODIFY ENTITIES OF z_i_plan
      ENTITY Plan
        CREATE FROM lt_create
          REQUEST ls_request.`,
  `MODIFY ENTITIES OF z_i_plan
      ENTITY Plan
        UPDATE AUTO FILL CID SET FIELDS WITH lt_update.`,
], "MODIFY ENTITIES, REQUEST is only valid for EXECUTE, AUTO FILL CID not valid for UPDATE");

statementVersionOk([
  {abap: `MODIFY ENTITIES OF zi_foobar
  ENTITY ent
  UPDATE SET FIELDS WITH VALUE #( ( foo = 'bar' ) )
  FAILED DATA(failed)
  REPORTED DATA(reported).`, rel: Version.OpenABAP},
], "MODIFY ENTITIES", Statements.ModifyEntities);
