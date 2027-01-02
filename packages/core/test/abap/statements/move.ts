import {statementExpectFail, statementType, statementVersion, statementVersionFail, statementVersionOk} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";
import {Version, Release, LanguageVersion} from "../../../src/version";

const tests = [
  "move 2 to lv_foo.",
  "move exact c_val to l_int.",
  "MOVE foo ?TO bar.",
  "MOVE '2' TO %bar.",
  "lv_foo = 2.",
  "rs_data-raw = gv_out.",
  "rv_bool = boolc( sy-subrc = 0 ).",
  "x = bit-set( 1 ).",
  "x = BIT-SET( val = 1 ).",
  "x = bit-set( lv_i + 1 ) BIT-AND y.",
  "x = BIT-NOT bit-set( 1 ).",
  "x = boolx( bool = i = 1 bit = 1 ).",
  "x = boolx( bool = i = 1 ).",
  "x = boolx( bool = i IS INITIAL ).",
  "x = BOOLX( bit = 2 bool = i = 1 AND j < 3 ).",
  "x = boolx( bool = line_exists( itab[ 1 ] ) ).",
  "rs_data-compressed_len = xstrlen( foo ).",
  "lo_repo ?= lcl_app=>repo_srv( )->get( <ls_list>-key ).",
  "foo ?= lo_obj->/iwbep/if_mgw_dp_int_facade~get_model( ).",
  "wa_asdf-cur = sy-tabix * ( -1 ).",
  "lv_test = ( lv_seconds / 3600 ) DIV 24.",
  "move asdf to foobar(3).",
  "lv_sdf = lv_dfd BIT-XOR lv_hex.",
  "foo = 'sdf' & 'sdf'.",
  "lv_foo = 'something'(002).",
  "lv_foo = 'foobar'(bl1).",
  "rs_data-len = xstrlen( foo ) - 2.",
  "rs_data-len = xstrlen( foo ) - field.",
  "lv_maxint = 2 ** 31 - 1.",
  "lv_moo = |foo \\| bar|.",
  "rs_data-len = xstrlen( foo ) - foo( ).",
  "iv_f = - lv_maxint.",
  "rs_data-len = xstrlen( foo ) - go_stream->rema( ).",
  "foo = method( 2 ).",
  "foo = method(\n 2 ).",
  "rv_res = BIT-NOT iv_x.",
  "rv_res = BIT-NOT BIT-NOT iv_x.",
  "rv_res = BIT-NOT BIT-NOT BIT-NOT iv_x.",
  "rv_res = iv_x BIT-AND BIT-NOT BIT-NOT iv_y.",
  "rv_res = BIT-NOT BIT-NOT bit-set( 1 ).",
  "rv_res = BIT-NOT CONV xstring( iv_x ).",
  "rv_res = BIT-NOT VALUE xstring( ).",
  "rv_res = BIT-NOT COND xstring( WHEN i = 1 THEN iv_x ).",
  "rv_res = BIT-NOT SWITCH xstring( i WHEN 1 THEN iv_x ).",
  "rv_res = BIT-NOT REDUCE xstring( INIT r = VALUE xstring( ) FOR j = 1 UNTIL j > 2 NEXT r = iv_x ).",
  "rv_res = BIT-NOT EXACT xstring( iv_x ).",
  "rv_res = BIT-NOT BIT-NOT CONV xstring( iv_x ).",
  "rv_res = iv_x BIT-AND BIT-NOT CONV xstring( iv_x ).",
  "rv_res = ( iv_x BIT-AND iv_y ) BIT-OR ( ( BIT-NOT iv_x ) BIT-AND iv_z ).",
  "rv_res = ( iv_x BIT-AND iv_y ) BIT-OR ( iv_x BIT-AND iv_z ).",
  "foo = method(\n2 ).",
  "index1 = index2 = index1 - 1.",
  "lv_chunk = iv_line+<match>-offset.",
  "lv_chunk = iv_line(<match>-length).",
  "lv_chunk = iv_line+<match>-offset(<match>-length).",
  "ls_/foo/bar-visible = 'X'.",
  "lv_type = mr_property->*-data-type.",
  "lr_ref->*-length = ls_type-length.",
  "x = column - '0.5'.",
  "e_flag-4 = 'X'.",
  "int = +1.",
  "int = -1.",
  "int = 1 - +1.",
  "int = 1 - -1.",
  "MOVE +1 TO int.",
  "target = conv string( field1 ) && conv string( field2 ).",

  "lv_foo = `foo` & `foo` & `foo` & `foo` & `foo` & `foo` & \n" +
    "`foo` & `foo` & `foo` & `foo` & `foo` & `foo` & `foo` & \n" +
    "`foo` & `foo` & `foo` & `foo` & `foo` & `foo` & `foo` & \n" +
    "`foo` & `foo` & `foo` & `foo` & `foo` & `foo` & `foo` & \n" +
    "`foo` & `foo` & `foo` & `foo` & `foo`.",

  "lv_foo = 'bar' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' &&\n" +
  "  'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo' && 'foo'.",

  "ls_extension = CORRESPONDING #( ls_line_item MAPPING /abc/comp_a = comp_a\n" +
  "  /abc/comp_b = comp_b\n" +
  "  /abc/comp_c = comp_c ).",

  "result = COND #(\n" +
  "  WHEN constant_value IS NOT INITIAL\n" +
  "  THEN `blabla`\n" +
  "  ELSE THROW cx_with_parameter( id ) ).",

  "MOVE foo(+100) TO bar.",
  "gs_structure-field$01 = 'val'.",
  "foo = bar ##called.",
  "##called foo = bar.",
  "DATA(ints) = NEW tyt_integer( ( 1 ) ( 2 ) ( 3 ) ).",
  "stref = NEW ty( LET a = 1 IN f = a ).",
  "iref = NEW i( LET a = 1 IN a + 1 ).",
  "tref = NEW string_table( LET h = `x` IN ( h ) ( h ) ).",
  "tref = NEW string_table( FOR k = 1 THEN k + 1 WHILE k < 3 ( |{ k }| ) ).",
  "ttref = NEW tty( LET n = 1 IN FOR o IN tab ( f = n ) ).",
  "ttref = NEW tty( ( LINES OF tab ) ( ) ).",
  "stref = NEW ty( BASE st f = 1 ).",
  "oref = NEW lcl( LET a = 1 IN ).",
  "oref = NEW #( LET a = 1 b = 2 IN ).",
  "ttref = NEW tty( f = 1 ( s = `a` ) ( s = `b` ) ).",
  "DATA(lt_list) = VALUE mo_out->ty_list_tt( ( 1 ) ).",
  `DATA(sdf) = VALUE numtp( me->s_mesh-t_mara\\_ean[ s_mesh-t_mara[ matnr = matnr ] eantp = 'AA' ]-bar ).`,
  "CAST cl_class( x )->property = blah.",
  "CAST cl_class( x )->property-component = blah.",
  "CAST cl_class( x->y->z )->property-component = blah.",
  "CAST cl_class( x->y->z )->property-component = cl_other_class=>constant.",
  "NEW zcl_foo( )->prop = bar.",
  "boo = VALUE #( BASE moo ( LINES OF <foo>-bar ) ).",

  "DATA(other_cases) = VALUE test_cases(\n" +
  "  ( test_case )\n" +
  "  ( expression = `blah` expected_result = abap_true ) ).",

  "moo = REDUCE string( INIT x TYPE string\n" +
  "  FOR wa IN material_data\n" +
  "  WHERE ( plnal = opr->plnal AND plnnr = opr->plnnr )\n" +
  "  NEXT x = |{ x } { wa-matnr alpha = out }, | ).",

  // string templates
  "lv_str = | { zif_bar=>and ALIGN = RIGHT WIDTH = 5 } |.",
  "lv_str = | { zif_bar=>and ALIGN = RIGHT WIDTH = 5  PAD = '_' } |.",
  "lv_str = |{ k WIDTH = 78 ALIGN = LEFT PAD = space }*|. ",
  "<timezone>-datetime = |{ tstamp TIMEZONE = <timezone>-tzone TIMESTAMP = USER }|. ",
  "<timezone>-datetime = |{ tstamp TIMESTAMP = USER TIMEZONE = <timezone>-tzone }|. ",
  "<timezone>-datetime = |{ tstamp TIMEZONE = <timezone>-tzone }|. ",
  "<timezone>-datetime = |{ tstamp TIMESTAMP = USER }|. ",

  "lv_number = |{ lv_number DECIMALS = 2 NUMBER = RAW SIGN = LEFT }|.",
  "lv_number = |{ lv_number DECIMALS = lv_dec NUMBER = RAW SIGN = LEFT }|.",
  "lv_number = |{ lv_number NUMBER = RAW SIGN = LEFT }|.",
  "lv_number = |{ lv_number SIGN = LEFT }|.",

  `DATA(foo) = REDUCE i( INIT s TYPE i FOR i = 1 UNTIL i > 10 NEXT s = s + i ).`,
  `x = REDUCE i( INIT s = 0 <z> TYPE ty_row FOR i = 1 UNTIL i > 3 NEXT <z> = t[ i ] s = s + <z>-n ).`,
  `x = REDUCE i( INIT s = 0 <z> = t[ 1 ] FOR i = 1 UNTIL i > 3 NEXT <z> = t[ i ] s = s + <z>-n ).`,

  `gp_amount_sp = REDUCE #(
    INIT x TYPE vbrk-netwr
    FOR <i> IN invoices
    WHERE ( vtweg = '20' )
    NEXT x = x + <i>-kwert ).`,

  `DATA(lr_sdf) = REF #( foobar OPTIONAL ).`,
  `DATA(lr_sdf) = REF #( itab[ 4 ] DEFAULT dref ).`,
  `rv_amount = - abs( foo-bar ).`,
  `ls_struct-amount = - ( iv_amount1 / ls_struct2-amount2 ) * ls_struct2-amount3.`,
  `DATA(lt_tab) = VALUE lty_bar( FOR d IN tab INDEX INTO i ( id = lv_id number = i ) ).`,
  `et_errors = CORRESPONDING #( lt_errors MAPPING company_code = doc-bukrs fiscal_year = doc-gjahr ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub MAPPING x = a ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING sub2 = sub ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub EXCEPT y ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub MAPPING x = a EXCEPT * ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING k = l ( sub2 = sub MAPPING x = a y = b ) ( tab2 = tab MAPPING z = c ) EXCEPT m ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub MAPPING ( deep2 = deep MAPPING x = a ) ) ).`,
  `d2 = CORRESPONDING #( DEEP d1 MAPPING ( tab2 = tab MAPPING x = a EXCEPT y ) ).`,
  `ri_entity_object = CAST #( LET collectors = get_collectors( ) IN collectors[ type = iv_type ]-collector ).`,
/*
  `DATA(request_count) = REDUCE int2( INIT x = 0
    FOR GROUPS request OF s_blame_author IN t_blame_author
    GROUP BY s_blame_author-request
    NEXT x = x + 1 ).`,
    */

  `
mock_cds_db = cl_cds_test_environment=>create_for_multiple_cds( i_for_entities = VALUE #(
  ( VALUE #( i_for_entity = parameter_cds-fmt i_dependency_list = VALUE #( ( parameter-fmt ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmttype i_dependency_list = VALUE #( ( parameter-fmttype ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmttypet i_dependency_list = VALUE #( ( parameter-fmttypet ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmtvers i_dependency_list = VALUE #( ( parameter-fmtvers ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmtconst i_dependency_list = VALUE #( ( parameter-fmtconst ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmtenum i_dependency_list = VALUE #( ( parameter-fmtenum ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmtenumv i_dependency_list = VALUE #( ( parameter-fmtenumv ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-fmtattrf i_dependency_list = VALUE #( ( parameter-fmtattrf ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-node i_dependency_list = VALUE #( ( parameter-node ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-nodefld i_dependency_list = VALUE #( ( parameter-nodefld ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-nodefldg i_dependency_list = VALUE #( ( parameter-nodefldg ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-noderec i_dependency_list = VALUE #( ( parameter-noderec ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-noderecg i_dependency_list = VALUE #( ( parameter-noderecg ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-nodeact i_dependency_list = VALUE #( ( parameter-nodeact ) ) ) )
  ( VALUE #( i_for_entity = parameter_cds-nodeactparam i_dependency_list = VALUE #( ( parameter-nodeactparam ) ) ) )
) ).`,

  `lt_vals = VALUE #(
    ( classnum = 'FOO_DAT' name_char = 'WER'  value = data-sdf )
    ( classnum = 'FOO_DAS' name_char = 'EWR'  value = data-rew )
    ( classnum = 'FOO_AMS' name_char = 'WER'  value = sdfsd )
    ( classnum = 'FOO_AMS' name_char = 'WER'  value = data-hg )
    ( classnum = 'FOO_AMS' name_char = 'EWR'  value = ls_gfh-value )
    ( classnum = 'FOO_AMS' name_char = 'REW'  value = |{ data-hgf }| )
    ( classnum = 'FOO_ROW' name_char = 'WER'  value = lv_dfgdf )
    ( classnum = 'FOO_ROW' name_char = 'SDF'  value = data-yrt )
    ( classnum = 'FOO_ROW' name_char = 'SDF'  value = yrt-value )
    ( classnum = 'FOO_ROW' name_char = 'SDF'  value = |{ data-gfg }| ) ).`,

  `lt_vals = VALUE #(
      ( classnum = 'FOO_DAT' name_char = 'WER'  value = data-sdf )
      ( classnum = 'FOO_DAS' name_char = 'EWR'  value = data-rew )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = sdfsd )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = abc )
      ( classnum = 'FOO_AMS' name_char = 'ERW'  value = sdfsd )
      ( classnum = 'FOO_AMS' name_char = 'REW'  value = sdfsd )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = data-hg )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = sdfds )
      ( classnum = 'FOO_AMS' name_char = 'EWR'  value = sdfs )
      ( classnum = 'FOO_AMS' name_char = 'EWR'  value = ls_gfh-value )
      ( classnum = 'FOO_AMS' name_char = 'REW'  value = sdfds )
      ( classnum = 'FOO_ROW' name_char = 'WER'  value = lv_dfgdf )
      ( classnum = 'FOO_ROW' name_char = 'WRE'  value = sdfs )
      ( classnum = 'FOO_ROW' name_char = 'WER'  value = sdfds )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = sdfds )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = data-yrt )
      ( classnum = 'FOO_ROW' name_char = 'SDFS' value = sdfsd )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = sdfds )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = yrt-value )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = sdfsd ) ).`,

  `lt_vals = VALUE #(
      ( classnum = 'FOO_DAT' name_char = 'WER'  value = data-sdf )
      ( classnum = 'FOO_DAS' name_char = 'EWR'  value = data-rew )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = sdfsd )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = |{ data-fgh NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_AMS' name_char = 'ERW'  value = |{ data-hgf NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_AMS' name_char = 'REW'  value = |{ data-hgf NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = data-hg )
      ( classnum = 'FOO_AMS' name_char = 'WER'  value = |{ data-gfh NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_AMS' name_char = 'EWR'  value = |{ data-hfs NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_AMS' name_char = 'EWR'  value = ls_gfh-value )
      ( classnum = 'FOO_AMS' name_char = 'REW'  value = |{ data-hgf }| )
      ( classnum = 'FOO_ROW' name_char = 'WER'  value = lv_dfgdf )
      ( classnum = 'FOO_ROW' name_char = 'WRE'  value = |{ data-fgd NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_ROW' name_char = 'WER'  value = |{ data-fgd NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = |{ data-yrs NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = data-yrt )
      ( classnum = 'FOO_ROW' name_char = 'SDFS' value = |{ data-ytr NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = |{ data-ytr NUMBER = ENVIRONMENT }| )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = yrt-value )
      ( classnum = 'FOO_ROW' name_char = 'SDF'  value = |{ data-gfg }| ) ).`,

  "DATA(bar) = + '11'.",
  "DATA(bar) = +'sdf'.",
  "DATA(test) = VALUE string_table( ( `( 1 =`) ).",
  "DATA(test) = VALUE string_table( (`( 1 =` ) ).",
  "result = NEW cl_oo_class( myname )->class-descript.",
  "rv_inbound_fm = 'CONVERSION_EXIT_' && get_field_ref( iv_table = iv_table iv_field = iv_field )->edit_mask+2 && '_INPUT'.",
  "result = xsdbool( FILTER #( messages USING KEY type IN message_error_types WHERE type = table_line ) IS NOT INITIAL ).",
  "reported = CORRESPONDING #( DEEP update_reported ).",
  "DATA(sdfs) = EXACT i( 5 ) + 3.",
  "DATA(sdfs) = SWITCH i( val WHEN 2 THEN 2 ) + 2.",
  "DATA(sdfs) = VALUE syst( mandt = '22' ) + 2.", // note that this is not a syntax error on 751, but a runtime error
  "DATA(sdfs) = CORRESPONDING syst( val ) + 2.",  // note that this is not a syntax error on 751, but a runtime error
  `lv_var = get_field('FOO').`,
  `DATA(sdfs) = NEW ty_sdfsd( ( option = 'EQ' sign = 'E' low = '90' ) ).`,
  `DATA(dat1) = COND string( WHEN 1 = 2 THEN 'asdf' WHEN 'sdf' = '' THEN '').`,
  `DATA(dat2) = CONV string( 'sdf').`,
  `DATA(sdfs) = SWITCH string( val WHEN 2 THEN 'sdf').`,
  `<ls_list>-sdfds = |{ lv_order_date DATE = (cl_abap_format=>d_user) }|.`,
  `result = REDUCE string( INIT s = 0
      FOR  i = 0 WHILE i < strlen( input )
      NEXT s += COND i( LET current_val = to_upper( input+i(1) ) IN
      WHEN contains( val = 'QZ' sub = current_val ) THEN 10
      ELSE 0
      ) ).`,
  `result = REDUCE string( INIT s = 0
      FOR  i = 0 WHILE i < strlen( input )
      NEXT s += 2 ).`,
  `result = VALUE ztimem_line_t(
        FOR part IN parts
        FOR line IN part-lines
        ( line ) ).`,
  `datetime = REDUCE #(
          INIT dt = '00000000000000'
          FOR step IN system-steps
          FOR action IN step-actions
          NEXT dt = COND #(
          WHEN action-date > dt(8) AND action-time > dt+8
          THEN |{ action-date DATE = RAW }{ action-time TIME = RAW }| ELSE dt ) ).`,
  `tab2 = VALUE #( ( LINES OF tab1 TO index ) ).`,
  `tab2 = VALUE #( ( LINES OF tab1 FROM index ) ).`,
  `tab2 = VALUE #( ( LINES OF tab1 FROM index TO index ) ).`,

  `DATA(sdf) = VALUE initial_numbers(
    FOR GROUPS grouping_group OF initial_line IN initial_numbers
    GROUP BY ( group = initial_line-group )
    ( group = grouping_group-group
    ) ).`,

  `aggregated_data = VALUE aggregated_data( BASE aggregated_data
      FOR GROUPS ls_group OF ls_numgrp IN initial_numbers
        GROUP BY ( group = ls_numgrp-group  count = GROUP SIZE )
        ASCENDING
      ( REDUCE aggregated_data_type(
        INIT ls_agr_data = VALUE aggregated_data_type( )
         FOR ls_grp_data IN GROUP ls_group
        NEXT ls_agr_data = VALUE #(
                                group = ls_group-group
                                count = ls_group-count
                                sum = 2
                                max = 2
                                min = 2
                                average = ls_agr_data-sum / ls_agr_data-count
                               )

     ) ) ).`,

  `aggregated_data = REDUCE aggregated_data(
  INIT aggregated = VALUE aggregated_data( )
       data = VALUE aggregated_data_type( )
  FOR GROUPS <group_key> OF <wa> IN initial_numbers
    GROUP BY <wa>-group ASCENDING
  NEXT data = VALUE #( group = <group_key> )
       aggregated = VALUE #( BASE aggregated ( data ) ) ).`,

  `    aggregated_data = VALUE #(
  FOR GROUPS grp OF rec IN initial_numbers
  GROUP BY ( group = rec-group cnt = GROUP SIZE )
  LET res = REDUCE aggregated_data_type( INIT tmp = VALUE aggregated_data_type( min = initial_numbers[ group = grp-group ]-number )
            FOR rec2 IN GROUP grp
            NEXT tmp-sum = tmp-sum + rec2-number
               tmp-min = COND #( WHEN tmp-min > rec2-number THEN rec2-number ELSE tmp-min )
               tmp-max = COND #( WHEN tmp-max < rec2-number THEN rec2-number ELSE tmp-max )
            ) IN
            ( group = grp-group
              count = grp-cnt
              sum = res-sum
              min = res-min
              max = res-max
              average = res-sum / grp-cnt ) ).`,

  `DATA(sdf1) = + VALUE i( ).`,
  `DATA(sdf2) = - VALUE i( ).`,
  `DATA(sdf3) = + CONV i( 1 ).`,
  `DATA(sdf4) = - CONV i( 1 ).`,
  `DATA(sdf1) = + + VALUE i( ).`,
  `DATA(sdf2) = + + - + VALUE i( ).`,

  `DATA(x) = COND i( WHEN mo_server->ms_db-id_prev_app IS INITIAL THEN THROW _('CX_STACK_EMPTY - NO CALLING APP FOUND') ).`,
  `FINAL(dat) = 2.`,
  `?moo = 5.`,
  `lv_temp = lv_temp+(w_init).`,

  `DATA(lv) = SWITCH #( me->var->get( )
      WHEN zif_bar=>moo-sl
        OR zif_bar=>moo-su THEN dsf-bar
      ELSE THROW zcx_bar( MESSAGE e022 ) ).`,

  `MOVE foo TO bar PERCENTAGE len.`,
  `MOVE foo-moo TO bar PERCENTAGE 100 RIGHT.`,
  `lt_root_create = CORRESPONDING #( roots CHANGING CONTROL EXCEPT DeleteHidden UpdateHidden ValidTo ).`,
  `lv_min = |{ cl_foobar=>gc_min_value SIGN = LEFT ALIGN = (cl_abap_format=>a_left) NUMBER = USER }|.`,
  `lv_text = |{ ev_netwr CURRENCY = ev_ccrcy NUMBER = USER } { ev_ccrcy }|.`,
  `MOVE <fs>-field+40() TO adr-name2.`,
  `stru-/val/ue = <fs>-/foo/bar/moo/boo.`,
  // literal directly before the closing bracket or brace, reported by parser_missing_space
  `lv_val = lt_tab[ key1 = 'ABC']-field.`,
  `lv_val = lt_tab[ key1 = 'ABC' ]-field.`,
  `lv_val = lt_tab[ key1 = 'ABC']-field / 10.`,
  `lv_val = lt_tab[ key1 = 'ABC' ]-field / 10.`,
  `lv_val = |{ lv_num WIDTH = 10 ALIGN = RIGHT PAD = '0'}|.`,
  `lv_val = |{ lv_num WIDTH = 10 ALIGN = RIGHT PAD = '0' }|.`,
  "lv_val = |{ `0`}|.",
  "lv_val = |{ 'a'}x{ 'b' }|.",
  "x = COND #( WHEN x = 0 THEN LET h = 5 IN h * 2 ELSE 1 ).",
  "x = COND #( WHEN x = 0 THEN 1 ELSE LET k = 5 IN k * 2 ).",
  "x = COND #( LET a = 1 IN WHEN x = a THEN LET b = 2 IN a + b ELSE LET c = 3 IN a + c ).",
  "x = COND #( WHEN x = 0 THEN LET t = 1 IN THROW zcx_foo( ) ELSE 1 ).",
  "x = SWITCH #( x WHEN 0 THEN LET m = 4 IN m ELSE LET n = 5 IN n ).",
  "x = COND #( WHEN x = 1 THEN 2 ELSE THROW RESUMABLE zcx_foo( ) ).",
  "x = COND #( WHEN x = 1 THEN 2 ELSE THROW SHORTDUMP zcx_foo( ) ).",
  "x = COND #( WHEN x = 1 THEN THROW SHORTDUMP zcx_foo( previous = lx ) ELSE 2 ).",
  "x = COND #( WHEN x = 1 THEN 2 ELSE LET t = 1 IN THROW SHORTDUMP zcx_foo( MESSAGE e001(00) WITH t ) ).",
  "x = SWITCH #( x WHEN 1 THEN 2 ELSE THROW SHORTDUMP zcx_foo( ) ).",
  "x = SWITCH #( x WHEN 1 THEN THROW SHORTDUMP zcx_foo( ) WHEN 2 THEN 3 ).",
  // SHORTDUMP as the name of the class
  "x = COND #( WHEN x = 1 THEN 2 ELSE THROW shortdump( ) ).",
  "x = SWITCH #( LET a = 1 IN x WHEN a THEN LET b = 2 IN a + b WHEN 2 THEN 3 ).",
];

statementType(tests, "MOVE", Statements.Move);

const versions = [
  {abap: "lo_foo = NEW zcl_class( ).", rel: Release.v740sp02},
  {abap: "lo_obj = CAST cl_abap_objectdescr( cl_abap_objectdescr=>describe_by_object_ref( ii_handler ) ).", rel: Release.v740sp02},
  {abap: "DATA(lo_obj) = CAST cl_abap_objectdescr(\n cl_abap_objectdescr=>describe_by_object_ref( ii_handler ) ).", rel: Release.v740sp02},
  {abap: "foo = CORRESPONDING #( get( ) ).", rel: Release.v740sp05},
  {abap: "lv_commit = CONV #( iv_branch ).", rel: Release.v740sp02},
  {abap: "lv_value = REF #( attribute_value ).", rel: Release.v740sp02},
  {abap: "ev_filename = mt_files[ 1 ]-key-obj_name.", rel: Release.v740sp02},
  {abap: "DATA(new_level) = VALUE #( mt_levels[ random_int ] OPTIONAL ).", rel: Release.v740sp08},
  {abap: "land_text = countries[ land1 = lv_foo ]-landx50.", rel: Release.v740sp02},
  {abap: "DATA(lt_tkey) = VALUE cvt_selops( ( option = 'EQ' sign   = 'I' low    = 'sdf' ) ).", rel: Release.v740sp02},
  {abap: "lv_xstr = CAST cl_sxml_string_writer( li_writer )->get_output( ).", rel: Release.v740sp02},
  {abap: "lv_value = COND #( WHEN type_kind = 'r' THEN 's' WHEN type_kind = 'h' THEN 'b' ELSE 'sd' ).", rel: Release.v740sp02},
  {abap: "moo = COND string( WHEN 1 = 2 THEN '12' ELSE '34' ) && 'bar'.", rel: Release.v740sp02},
  {abap: "lv_commit = lo_repo->get_branch( CONV #( iv_branch ) )->get_data( )-sha1.", rel: Release.v740sp02},
  {abap: "foo = gt_det[ <lv_row> ].", rel: Release.v740sp02},
  {abap: "foo = li_foo->create( VALUE #( ) ).", rel: Release.v740sp02},
  {abap: "foo = mi_foo->update( CORRESPONDING #( get( ) EXCEPT field ) ).", rel: Release.v740sp05},
  {abap: "foo = VALUE /bobf/t_frw_name( ).", rel: Release.v740sp02},
  {abap: "foo = switch #( i_popup when abap_true then c_popup when abap_false then c_full ).", rel: Release.v740sp02},
  {abap: "_locale = SWITCH #( i_locale WHEN `` THEN get_locale( ) ELSE i_locale ).", rel: Release.v740sp02},
  {abap: "r_source = VALUE #( BASE r_source ( source_line ) ).", rel: Release.v740sp02},
  {abap: "foo = VALUE #( ( col1 = 13 col2 = 232 col3 = 332 ) ).", rel: Release.v740sp02},
  {abap: "excluded = value #( ( b_01 ) ).", rel: Release.v740sp02},
  {abap: "excluded = value #( ( foo = b_01 ) ( bar = b_02 ) ).", rel: Release.v740sp02},
  {abap: "excluded = value #( ( b_01 ) ( b_02 ) ).", rel: Release.v740sp02},
  {abap: "DATA(lt_tadir) = VALUE tt_tadir( FOR ls_object IN it_objects (\n" +
    "pgmid = ls_object-pgmid\n" +
    "object = ls_object-object\n" +
    "obj_name = ls_object-obj_name ) ).", rel: Release.v740sp05},
  {abap: "foo = VALUE #(\n" +
    "( col1 = 11 col2 = 211 col3 = 311 )\n" +
    "( col1 = 11 col2 = 212 col3 = 312 )\n" +
    "( col1 = 12 col2 = 221 col3 = 321 )\n" +
    "( col1 = 12 col2 = 222 col3 = 322 )\n" +
    "( col1 = 13 col2 = 231 col3 = 331 )\n" +
    "( col1 = 13 col2 = 232 col3 = 332 ) ).", rel: Release.v740sp02},
  {abap: "moo = VALUE #(\n" +
    "FOR j = 1 THEN i + 1 WHILE j <= i_cols (\n" +
    "row = i\n" +
    "col = j ) ).", rel: Release.v740sp05},
  {abap: "r_grid->grid_cells = VALUE #(\n" +
    "FOR i = 1 THEN i + 1 WHILE i <= i_rows\n" +
    "FOR j = 1 THEN j + 1 WHILE j <= i_cols (\n" +
    "row = i\n" +
    "col = j ) ).", rel: Release.v740sp05},
  {abap: "r_cells_alive = lines( FILTER #( cells USING KEY key_alive WHERE alive = abap_true ) ).", rel: Release.v740sp08},
  {abap: "foo = CORRESPONDING #( <ls_data> MAPPING country = coun currency = curr ).", rel: Release.v740sp05},
  {abap: "foo = CORRESPONDING #( <ls_data> MAPPING country = coun currency = curr EXCEPT bar ).", rel: Release.v740sp05},
  {abap: "foo = CORRESPONDING #( <ls_data> MAPPING country = coun currency = curr EXCEPT * ).", rel: Release.v740sp05},
  {abap: "ct_usage[ id = c_excel ]-enabled = abap_false.", rel: Release.v740sp02},
  {abap: "ct_usage[ KEY name id = c_excel ]-enabled = abap_false.", rel: Release.v740sp02},
  {abap: "ct_usage[ TABLE KEY name id = c_excel ]-enabled = abap_false.", rel: Release.v740sp02},
  {abap: "foo = bar[ TABLE KEY primary_key COMPONENTS id = 2 ].", rel: Release.v740sp02},
  {abap: "e_object->mt_toolbar[ function = <tb>-function ]-disabled = abap_true.", rel: Release.v740sp02},
  {abap: "ro_elem = VALUE #( char_table[ char = lv_char ]-elem DEFAULT NEW lcl_lisp_char( lv_char ) ).", rel: Release.v740sp08},
  {abap: "color = VALUE #( ( color-col = color_on ) ).", rel: Release.v740sp02},
  {abap: "foo = VALUE #( ( ) ).", rel: Release.v740sp02},
  {abap: "DATA(message) = COND #( LET len = strlen( i_message ) IN WHEN len > 0 THEN 'sdf' ).", rel: Release.v740sp02},
  {abap: "r_list = VALUE #( FOR <attribute> IN sdf->attributes ( <attribute>-name ) ).", rel: Release.v740sp05},
  {abap: "thesum = thesum + me->matrix[ x ] * i_matrix->matrix[ j ].", rel: Release.v740sp02},
  {abap: "thesum = thesum + me->matrix[ x ][ j ] * i_matrix->matrix[ j ][ y ].", rel: Release.v740sp02},
  {abap: "foo = CONV decfloat16( _num_samples ).", rel: Release.v740sp02},
  {abap: "t->matrix[ 1 ][ 4 ] = i_rotate_about_line->x.", rel: Release.v740sp02},
  {abap: "DATA(asdf) = VALUE zfoo(\n" +
    "FOR ls_sdf IN  lt_sdf WHERE ( classtype = '001' AND classnum = 'SOMETHING' )\n" +
    "( ls_sdf ) ).", rel: Release.v740sp05},
  {abap: "DATA(asdf) = VALUE zfoo(\n" +
    "FOR ls_sdf IN  lt_sdf FROM bar WHERE ( classnum = 'SOMETHING' )\n" +
    "( ls_sdf ) ).", rel: Release.v740sp05},
  {abap: "DATA(asdf) = VALUE zfoo(\n" +
    "FOR ls_sdf IN  lt_sdf TO bar WHERE ( classnum = 'SOMETHING' )\n" +
    "( ls_sdf ) ).", rel: Release.v740sp05},
  {abap: "DATA(asdf) = VALUE zfoo(\n" +
    "FOR ls_sdf IN  lt_sdf FROM moo TO bar WHERE ( classnum = 'SOMETHING' )\n" +
    "( ls_sdf ) ).", rel: Release.v740sp05},
  {abap: "et_blah = VALUE #( field = 2 ( id = c_bac ) ( id = c_gen ) ).", rel: Release.v740sp02},
  {abap: "foo = EXACT #( blah ).", rel: Release.v740sp02},
  {abap: "DATA(lv_end_date) = CONV zcreated( ms_periods-end_d ) + 235959.", rel: Release.v740sp02},
  {abap: "target[] = FILTER #( lt_tab[] IN lt_tab2[] WHERE field = var ).", rel: Release.v740sp08},
  {abap: "DATA(u) = FILTER #( t USING KEY primary_key EXCEPT WHERE a = 'b' ).", rel: Release.v740sp08},
  {abap: "DATA(v) = FILTER #( t USING KEY primary_key EXCEPT IN w WHERE a = a ).", rel: Release.v740sp08},
  {abap: "DATA(x) = FILTER #( t EXCEPT USING KEY primary_key WHERE a = 'b' ).", rel: Release.v740sp08},
  {abap: "DATA(y) = FILTER #( t EXCEPT IN w USING KEY primary_key WHERE a = a ).", rel: Release.v740sp08},
  {abap: "lt_result = CORRESPONDING table_type( lt_input DISCARDING DUPLICATES ).", rel: Release.v751},
  {abap: "DATA(result) = REDUCE string(\n" +
    "  INIT text = ``\n" +
    "  FOR i = 0 UNTIL i >= xstrlen( source )\n" +
    "  LET char = CONV string( source+i(1) ) IN\n" +
    "  NEXT text = text && |{ char } | ).", rel: Release.v740sp08},

  {abap: "ro_type = SWITCH #( LET rnd = lo_rnd->get( ) IN rnd\n" +
    "  WHEN 3 THEN zcl_log=>go_error\n" +
    "  WHEN 4 THEN zcl_log=>go_debug ).", rel: Release.v740sp02},

  {abap: "DATA(new_cells) = VALUE tty_cell(\n" +
    "FOR cell IN cells\n" +
    "LET alive_neighbours = get_alive( )\n" +
    "IN ( col   = cell-col\n" +
    "     row   = cell-row\n" +
    "     alive = rule( ) ) ).", rel: Release.v740sp05},

  {abap: "ls_line = CORRESPONDING #( is_data\n" +
    "  MAPPING\n" +
    "    field1 = lv_field1\n" +
    "    field2 = lv_field2\n" +
    "  EXCEPT\n" +
    "    field3 ).", rel: Release.v740sp05},

  {abap: "lt_range = VALUE #( sign = 'I' option = 'EQ' ( low = 'VAL1' )\n" +
    "( low = 'VAL2' )\n" +
    "option = 'NE' ( low = 'VAL3' )\n" +
    "( low = 'VAL4' ) ).", rel: Release.v740sp02},

  {abap: "lv_foo += 2.", rel: Release.v754},
  {abap: "lv_foo -= 2.", rel: Release.v754},
  {abap: "lv_foo /= 2.", rel: Release.v754},
  {abap: "lv_foo *= 2.", rel: Release.v754},
  {abap: "lv_foo &&= `abc`.", rel: Release.v754},

  {abap: "result = REDUCE i( INIT s = 0 FOR value IN values NEXT s += value ).", rel: Version.OpenABAP},
  {abap: "result = REDUCE i( INIT s = 0 FOR value IN values NEXT s -= value ).", rel: Version.OpenABAP},
  {abap: "result = REDUCE i( INIT s = 1 FOR value IN values NEXT s *= value ).", rel: Version.OpenABAP},
  {abap: "result = REDUCE i( INIT s = 1 FOR value IN values NEXT s /= value ).", rel: Version.OpenABAP},
  {abap: "result = REDUCE string( INIT s = `` FOR value IN values NEXT s &&= value ).", rel: Version.OpenABAP},

  {abap: "DATA(mode) = SWITCH edit_mode( id_edit_mode\n" +
    "  WHEN 'U' THEN asdf\n" +
    "  ELSE THROW zcx_exception( ) ).", rel: Release.v740sp02},

  {abap: `output = VALUE #(
    FOR GROUPS _tabname OF _dd03l IN dd03l
    GROUP BY _dd03l-tabname
    ( _tabname ) ).`, rel: Release.v740sp08},

  {abap: `output = VALUE #(
    FOR GROUPS _tabname OF _dd03l IN dd03l
    GROUP BY _dd03l-tabname
    ( _tabname ) ).`, rel: Version.OpenABAP},

  {abap: "lv_foo *= 2.", rel: Version.OpenABAP},

  {abap: "lv_value = get_ref( )->*.", rel: Release.v756},
  {abap: "lv_value = zcl_foo=>get_ref( )->*.", rel: Release.v756},
  {abap: "lv_value = lo_obj->get_ref( iv_name )->*.", rel: Release.v756},
  {abap: "lv_value = NEW zcl_foo( )->get_ref( )->*.", rel: Release.v756},
  {abap: "lv_value = get_ref( )->*-comp.", rel: Release.v756},
  {abap: "lv_value = zcl_foo=>get_ref( )->*-comp-sub+1(2).", rel: Release.v756},
  {abap: "lv_value = lo_obj->get_ref( iv_name )->*+1(2).", rel: Release.v756},
  {abap: "lv_value = lo_obj->get_ref( )->*[].", rel: Release.v756},
  {abap: "lv_value = lo_obj->get_ref( )->*->comp.", rel: Release.v756},
  {abap: "lv_value = lo_obj->get_ref( )->*-ref->meth( ).", rel: Release.v756},

];

statementVersion(versions, "MOVE", Statements.Move);

const ok = [
  {abap: `lv_ref_bgqc_name->* = me->ms_item-obj_name.`, rel: Release.v756},
  {abap: `DATA(sdf1) = CAST ty( val )->*.`, rel: Release.v740sp08},
  {abap: `DATA(sdf) = VALUE tystru( sdf = CAST tynumc( foo )->* ).`, rel: Release.v740sp08},
  {abap: `foo = CAST ty( val )->*-comp-sub.`, rel: Release.v740sp08},
  {abap: `foo = CAST ty( val )->*-comp+1(2) && CAST ty( val )->*+1(2).`, rel: Release.v740sp08},
  {abap: `foo = CAST ty( val )->*-ref->meth( ).`, rel: Release.v740sp08},
  {abap: `foo = CAST ty( val )->*-ref->meth( )->*-comp.`, rel: Release.v756},
  // before 7.57 this is a field "final" with length "x", check_syntax reports the missing inline FINAL( ) support
  {abap: `FINAL(x) = 41.`, rel: Release.v756},
  {abap: `x = utclong_current( ).`, rel: Release.v750},
];

statementVersionOk(ok, "MOVE", Statements.Move);

const versionsFail = [
  {abap: "lv_foo *= 2.", rel: Release.v702},
  {abap: "x = bit-set( 1 ).", rel: Release.v700},
  {abap: "x = boolx( bool = i = 1 ).", rel: Release.v700},
  {abap: `move 2 to lv_foo.`, rel: Release.Newest, langVer: LanguageVersion.Cloud},
];

statementVersionFail(versionsFail, "MOVE");

const v757dyn = [
  {abap: "result = ref->(comp_name).", rel: Release.v757},
  {abap: "result = ref->('comp').", rel: Release.v757},
  {abap: "result = ref->(`comp`).", rel: Release.v757},
  {abap: "result = ref->(comp_name)->*.", rel: Release.v757},
  {abap: "result = struc-(comp_name).", rel: Release.v757},
  {abap: "result = struc-(comp_name)->*.", rel: Release.v757},
  {abap: "result = struc-('comp')->*.", rel: Release.v757},
  {abap: "result = ref->(comp_name->*).", rel: Release.v757},
  {abap: "result = obj->meth( )-(comp_name)->*.", rel: Release.v757},
  {abap: "result = obj->meth( )->(comp_name).", rel: Release.v757},
  {abap: "DATA(result) = ref->(comp_name).", rel: Release.v757},
  {abap: "DATA(result) = struc-(comp_name)->*.", rel: Release.v757},
  {abap: "ref->(comp_name) = 5.", rel: Release.v757},
  {abap: "struc-(comp_name) = 5.", rel: Release.v757},
  {abap: "ref->(comp_name)->* = 5.", rel: Release.v757},
  {abap: "struc-(comp_name)->(attr_name) = 5.", rel: Release.v757},
  {abap: "itab[ 1 ]->(comp_name) = 5.", rel: Release.v757},
  {abap: "itab[ 1 ]->(comp_name)->* = 5.", rel: Release.v757},
  {abap: "result = itab[ 1 ]->(comp_name).", rel: Release.v757},
  {abap: "result = itab[ 1 ]->(comp_name)->*.", rel: Release.v757},
  {abap: "struc-(s_name)-(comp_name) = 5.", rel: Release.v757},
];

statementVersionOk(v757dyn, "MOVE dynamic component/ref access v757", Statements.Move);

const v756dyn = [
  {abap: "ref->(comp_name) = 5.", rel: Release.v756},
  {abap: "result = ref->('comp').", rel: Release.v756},
];

statementVersionOk(v756dyn, "MOVE dynamic attribute access v756", Statements.Move);

const v756dynFail = [
  {abap: "ref->(comp_name) = 5.", rel: Release.v755},
];

statementVersionFail(v756dynFail, "MOVE dynamic attribute access before v756");

const v757dynFail = [
  {abap: "result = ref->( comp ).", rel: Release.v757},
  {abap: "result = ref->( comp).", rel: Release.v757},
  {abap: "result = ref->(comp ).", rel: Release.v757},
  {abap: "result = struc-( comp ).", rel: Release.v757},
  {abap: "result = struc-( comp).", rel: Release.v757},
  {abap: "result = struc-(comp ).", rel: Release.v757},
  {abap: "result = obj->meth( )-( comp )->*.", rel: Release.v757},
  {abap: "DATA(foo) = bar->( bar ).", rel: Release.v757},
  {abap: "DATA(foo) = bar->( bar).", rel: Release.v757},
  {abap: "DATA(foo) = bar->(bar ).", rel: Release.v757},
  {abap: "DATA(foo) = bar-( bar).", rel: Release.v757},
  {abap: "ref->( comp ) = 5.", rel: Release.v757},
  {abap: "ref->( comp) = 5.", rel: Release.v757},
  {abap: "struc-( comp ) = 5.", rel: Release.v757},
  {abap: "struc-(comp ) = 5.", rel: Release.v757},
];

statementVersionFail(v757dynFail, "MOVE dynamic access with internal whitespace");

// TYPE is only possible behind INIT of REDUCE, not behind LET and FOR
statementType([
  `x = CONV i( LET s = 1 <s> = t[ 1 ] IN s ).`,
  `x = CONV i( LET type = 1 IN type ).`,
  `x = EXACT #( LET h = '5' IN h ).`,
  `x = EXACT i( LET k = 5 IN k ).`,
  `x = EXACT i( LET a = 1 b = a IN a + b ).`,
  `x = REDUCE i( LET a = 1 IN INIT s TYPE i z = 0 <z> TYPE ty_row FOR j = 0 WHILE j < 3 NEXT s = s + a ).`,
  `t = VALUE #( FOR j = 1 THEN j + 1 UNTIL j > 3 LET s = j IN ( s ) ).`,
], "MOVE inline field definitions", Statements.Move);

statementExpectFail([
  `x = CONV i( LET s TYPE i IN 1 ).`,
  `x = CONV i( LET a = 1 s TYPE i IN 1 ).`,
  `x = CONV i( LET <s> TYPE i IN 1 ).`,
  `x = REDUCE i( LET a TYPE i IN INIT s = 0 FOR j = 0 UNTIL j > 3 NEXT s = s + 1 ).`,
  `x = REDUCE i( INIT s = 0 FOR j TYPE i UNTIL s > 3 NEXT s = s + 1 ).`,
  `x = REDUCE i( INIT s = 0 FOR j TYPE i THEN j + 1 WHILE s < 3 NEXT s = s + 1 ).`,
  `x = REDUCE i( INIT s = 0 FOR <j> TYPE i UNTIL s > 3 NEXT s = s + 1 ).`,
  `t = VALUE #( FOR j TYPE i UNTIL j > 3 ( j ) ).`,
  `t = VALUE #( FOR j = 1 UNTIL j > 3 LET s TYPE i IN ( s ) ).`,
], "MOVE inline field definitions with TYPE");

// CORRESPONDING, mapping with default value
statementVersion([
  {abap: `lt = CORRESPONDING #( BASE ( lt ) lt_tmp MAPPING ind = DEFAULT 'C' ).`, rel: Release.v758},
  {abap: `lt = CORRESPONDING #( lt_tmp MAPPING ind = src DEFAULT 'C' other = DEFAULT lv ).`, rel: Release.v758},
], "MOVE CORRESPONDING mapping DEFAULT", Statements.Move);

statementExpectFail([
  `lt = CORRESPONDING #( lt_tmp MAPPING DEFAULT 'C' ).`,
  `lt = CORRESPONDING #( lt_tmp MAPPING ind DEFAULT 'C' ).`,
], "MOVE CORRESPONDING mapping DEFAULT");

// CORRESPONDING, DISCARDING DUPLICATES behind a mapping of tabular components
statementType([
  `dst = CORRESPONDING #( src MAPPING uniq = rows DISCARDING DUPLICATES ).`,
  `dst = CORRESPONDING #( src MAPPING uniq = rows DISCARDING DUPLICATES b = a ).`,
  `dst = CORRESPONDING #( src MAPPING ( uniq = rows DISCARDING DUPLICATES MAPPING n = n ) ).`,
  `dst = CORRESPONDING #( src MAPPING ( uniq = rows DISCARDING DUPLICATES EXCEPT n ) ).`,
  `dst = CORRESPONDING #( src MAPPING ( uniq = rows DISCARDING DUPLICATES MAPPING n = n EXCEPT k ) b = a ).`,
], "MOVE CORRESPONDING mapping DISCARDING DUPLICATES", Statements.Move);

// CORRESPONDING, a mapping rule in parentheses has its own MAPPING or EXCEPT, and no DEFAULT
statementExpectFail([
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub ) y = x ).`,
  `d2 = CORRESPONDING #( d1 MAPPING y = x ( sub2 = sub ) EXCEPT z ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub MAPPING ( deep2 = deep ) ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub DEFAULT def ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = DEFAULT def ) ).`,
  `d2 = CORRESPONDING #( d1 MAPPING ( sub2 = sub DEFAULT def MAPPING k = k ) ).`,
], "MOVE CORRESPONDING mapping rule in parentheses");

statementExpectFail([
  `dst = CORRESPONDING #( src MAPPING ( uniq = rows DISCARDING DUPLICATES ) ).`,
  `dst = CORRESPONDING #( src MAPPING uniq = rows DEFAULT def DISCARDING DUPLICATES ).`,
], "MOVE CORRESPONDING mapping DISCARDING DUPLICATES");

// CORRESPONDING, EXACT and lookup table
statementType([
  `s2 = CORRESPONDING #( EXACT s1 ).`,
  `s2 = CORRESPONDING #( EXACT DEEP s1 ).`,
  `s2 = CORRESPONDING #( DEEP EXACT s1 ).`,
  `t2 = CORRESPONDING #( EXACT DEEP t1 DISCARDING DUPLICATES ).`,
  `s2 = CORRESPONDING #( exact ).`,
  `s2 = CORRESPONDING #( deep ).`,
  `t3 = CORRESPONDING #( t1 FROM t2 USING key = k ).`,
  `t1 = CORRESPONDING #( t1 FROM t2 USING a = a b = b ).`,
  `t3 = CORRESPONDING ty_tab( t1 FROM t2 USING KEY primary_key key = k ).`,
  `t3 = CORRESPONDING #( t1 FROM t2 USING KEY sec a = b MAPPING c = d EXCEPT e ).`,
], "MOVE CORRESPONDING EXACT and lookup table", Statements.Move);

// CORRESPONDING, APPENDING
statementVersion([
  {abap: `t3 = CORRESPONDING #( APPENDING ( t2 ) t1 ).`, rel: Release.v756},
  {abap: `t3 = CORRESPONDING #( APPENDING BASE ( t2 ) t1 ).`, rel: Release.v756},
  {abap: `s2 = CORRESPONDING #( DEEP APPENDING ( s2 ) s1 ).`, rel: Release.v756},
  {abap: `s2 = CORRESPONDING #( DEEP APPENDING BASE ( s2 ) s1 MAPPING a = b ).`, rel: Release.v756},
], "MOVE CORRESPONDING APPENDING", Statements.Move);

statementExpectFail([
  `t3 = CORRESPONDING #( APPENDING t1 ).`,
  `t3 = CORRESPONDING #( t1 FROM t2 USING ).`,
  `t3 = CORRESPONDING #( t1 FROM t2 USING KEY sec ).`,
], "MOVE CORRESPONDING APPENDING and lookup table");

// FOR GROUPS with WHERE
statementVersionOk([
  {abap: `DATA(lt_sum) = VALUE ty_tab(
  FOR GROUPS <key> OF <g> IN lt_src WHERE ( pos = 'C' )
      GROUP BY ( id = <g>-id )
  LET line = REDUCE #( INIT l TYPE ty_line FOR <m> IN GROUP <key>
                       NEXT l-id = <m>-id l-qty = l-qty + <m>-qty )
  IN ( line ) ).`, rel: Release.v740sp08},
  {abap: `lt = VALUE #( FOR GROUPS g OF w IN lt_src WHERE ( pos = 'C' ) GROUP BY w-id ( id = g ) ).`, rel: Release.v740sp08},
], "MOVE FOR GROUPS WHERE", Statements.Move);

statementExpectFail([
  `lt = VALUE #( FOR GROUPS g OF w IN lt_src WHERE pos = 'C' GROUP BY w-id ( id = g ) ).`,
], "MOVE FOR GROUPS WHERE");

// FOR GROUPS, additions, no group name, expression as the group key
statementVersionOk([
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t FROM 1 TO 3 GROUP BY a-n ( g ) ).`, rel: Release.v740sp08},
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t USING KEY s GROUP BY a-n ( g ) ).`, rel: Release.v740sp08},
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t INDEX INTO idx GROUP BY a-n ( idx ) ).`, rel: Release.v740sp08},
  {
    abap: `i = VALUE #( FOR GROUPS g OF a IN t TO 5 FROM 1 USING KEY s INDEX INTO idx WHERE ( n > 1 ) GROUP BY a-n ( g ) ).`,
    rel: Release.v740sp08,
  },
  {abap: `i = VALUE #( FOR GROUPS OF a IN t GROUP BY a-n ( a-n ) ).`, rel: Release.v740sp08},
  {abap: `i = VALUE #( FOR GROUPS OF <a> IN t GROUP BY ( k = <a>-k n = <a>-n ) ASCENDING ( <a>-n ) ).`, rel: Release.v740sp08},
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t GROUP BY a-n MOD 2 ( g ) ).`, rel: Release.v740sp08},
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t GROUP BY COND i( WHEN a-n > 1 THEN 1 ELSE 2 ) ( g ) ).`, rel: Release.v740sp08},
  {
    abap: `i = VALUE #( FOR GROUPS g OF a IN t GROUP BY a-n + 1 DESCENDING WITHOUT MEMBERS LET x = 1 IN ( g + x ) ).`,
    rel: Release.v740sp08,
  },
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t GROUP BY |{ a-k }x| ASCENDING AS TEXT ( strlen( g ) ) ).`, rel: Release.v740sp08},
], "MOVE FOR GROUPS additions", Statements.Move);

statementVersion([
  {abap: `i = VALUE #( FOR GROUPS g OF a IN t STEP 2 GROUP BY a-n ( g ) ).`, rel: Release.v757},
  {abap: `r = REDUCE i( INIT z = 0 FOR GROUPS OF a IN t INDEX INTO i STEP 2 GROUP BY a-n MOD 2 NEXT z = z + i ).`, rel: Release.v757},
], "MOVE FOR GROUPS STEP", Statements.Move);

statementExpectFail([
  `i = VALUE #( FOR GROUPS g OF a IN t WHERE ( n > 1 ) FROM 1 GROUP BY a-n ( g ) ).`,
  `i = VALUE #( FOR GROUPS g OF a IN t FROM 1 FROM 2 GROUP BY a-n ( g ) ).`,
  `i = VALUE #( FOR GROUPS g a IN t GROUP BY a-n ( g ) ).`,
], "MOVE FOR GROUPS additions");

// FOR GROUPS ... IN GROUP, groups the members of a group again
statementVersion([
  {abap: `u = VALUE #( FOR GROUPS g OF a IN t GROUP BY a-a ` +
    `FOR GROUPS h OF b IN GROUP g GROUP BY b-b ( a = g b = h ) ).`, rel: Release.v740sp08},
  {abap: `u = VALUE #( FOR GROUPS g OF a IN t GROUP BY a-a ` +
    `FOR GROUPS h OF b IN GROUP g WHERE ( n > 1 ) GROUP BY b-b FOR c IN GROUP h ( c ) ).`, rel: Release.v740sp08},
  {abap: `u = VALUE #( FOR GROUPS g OF a IN t GROUP BY a-a ` +
    `FOR GROUPS OF b IN GROUP g INDEX INTO i GROUP BY b-b ( b ) ).`, rel: Release.v740sp08},
], "MOVE FOR GROUPS IN GROUP", Statements.Move);

// FOR GROUPS, GROUP BY is mandatory
statementExpectFail([
  `i = VALUE #( FOR GROUPS g OF a IN t ( 1 ) ).`,
  `i = VALUE #( FOR GROUPS OF a IN t ( 1 ) ).`,
  `i = VALUE #( FOR GROUPS g OF a IN t LET x = 1 IN ( x ) ).`,
  `r = REDUCE i( INIT z = 0 FOR GROUPS g OF a IN t WHERE ( n = 1 ) NEXT z = z + 1 ).`,
], "MOVE FOR GROUPS without GROUP BY");

// VALUE, LINES OF additions
statementType([
  `u = VALUE #( ( LINES OF t USING KEY s ) ).`,
  `u = VALUE #( ( LINES OF t USING KEY (name) ) ).`,
  `u = VALUE #( ( LINES OF t FROM 1 TO 5 USING KEY s ) ( k = 'A' ) ).`,
  `u = VALUE #( ( LINES OF t USING KEY s TO 5 FROM 1 ) ).`,
], "MOVE VALUE LINES OF additions", Statements.Move);

statementVersion([
  {abap: `u = VALUE #( ( LINES OF t STEP 2 ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( ( LINES OF t STEP i + 1 ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( ( LINES OF t FROM 1 TO 5 STEP 2 ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( ( LINES OF t FROM 1 TO 5 STEP 2 USING KEY s ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( ( LINES OF t TO 5 USING KEY (name) STEP 2 FROM 1 ) ).`, rel: Release.v757},
], "MOVE VALUE LINES OF STEP", Statements.Move);

statementExpectFail([
  `u = VALUE #( ( LINES OF t STEP ) ).`,
  `u = VALUE #( ( LINES OF t STEP 2 STEP 2 ) ).`,
  `u = VALUE #( ( LINES OF t USING KEY ) ).`,
], "MOVE VALUE LINES OF additions");

// FOR ... IN itab, additions
statementType([
  `u = VALUE #( FOR a IN t INDEX INTO i USING KEY s ( k = a-k n = i ) ).`,
  `u = VALUE #( FOR a IN t USING KEY s INDEX INTO i ( k = a-k n = i ) ).`,
  `u = VALUE #( FOR <a> IN t INDEX INTO i USING KEY s FROM 1 TO 5 WHERE ( n > 1 ) ( k = <a>-k n = i ) ).`,
  `u = VALUE #( FOR a IN t TO 5 FROM 1 ( a ) ).`,
  `u = VALUE #( FOR a IN t USING KEY (name) ( a ) ).`,
  `u = VALUE #( FOR a IN t INDEX INTO i USING KEY (name) ( k = a-k n = i ) ).`,
  `u = VALUE #( FOR a IN t FROM 1 USING KEY s ( a ) ).`,
  `u = VALUE #( FOR a IN t FROM 1 INDEX INTO i ( k = a-k n = i ) ).`,
  `u = VALUE #( FOR a IN t TO 2 USING KEY (name) FROM 1 INDEX INTO i WHERE ( n > 1 ) ( k = a-k n = i ) ).`,
], "MOVE FOR IN additions", Statements.Move);

statementVersion([
  {abap: `u = VALUE #( FOR a IN t STEP 2 ( a ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( FOR a IN t STEP -1 WHERE ( n > 1 ) ( a ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( FOR a IN t FROM 1 TO 5 STEP 2 ( a ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( FOR a IN t STEP 2 FROM 1 ( a ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( FOR a IN t INDEX INTO i USING KEY s STEP 2 ( n = i ) ).`, rel: Release.v757},
  {abap: `r = REDUCE i( INIT z = 0 FOR a IN t INDEX INTO i USING KEY s STEP 2 NEXT z = z + i ).`, rel: Release.v757},
  {abap: `u = VALUE #( FOR a IN t STEP 2 INDEX INTO i ( k = a-k n = i ) ).`, rel: Release.v757},
  {abap: `u = VALUE #( FOR a IN t USING KEY s STEP 2 INDEX INTO i ( k = a-k n = i ) ).`, rel: Release.v757},
], "MOVE FOR IN STEP", Statements.Move);

statementExpectFail([
  `u = VALUE #( FOR a IN t WHERE ( n > 1 ) STEP 2 ( a ) ).`,
  `u = VALUE #( FOR a IN t USING KEY s USING KEY s ( a ) ).`,
  `u = VALUE #( FOR a IN t STEP ( a ) ).`,
  `u = VALUE #( FOR a IN t WHERE ( n > 1 ) FROM 1 ( a ) ).`,
  `u = VALUE #( FOR a IN t FROM 1 FROM 1 ( a ) ).`,
  `u = VALUE #( FOR a IN t FROM 1 USING KEY s USING KEY s ( a ) ).`,
], "MOVE FOR IN additions");

statementExpectFail([
  `ref = NEW string( tab[ 1 ] OPTIONAL ).`,
  `ref = NEW string( tab[ 1 ] DEFAULT x ).`,
  `ref = NEW tt( BASE tab ).`,
  `ref = NEW tt( LET a = tab IN BASE a ).`,
  `ref = NEW lcl( LET IN ).`,
  `ref = NEW tt( FOR a IN tab ).`,
], "MOVE NEW");

const booleanValues = [
  `flag = a > b.`,
  `flag = a <> b.`,
  `flag = a EQ b.`,
  `flag = ( a = b ).`,
  `flag = NOT a = b.`,
  `flag = NOT ( a = b ).`,
  `flag = 5 BETWEEN a AND b.`,
  `flag = a IN range.`,
  `flag = a IS NOT INITIAL.`,
  `flag = <fs> IS ASSIGNED.`,
  `flag = a > b AND line_exists( tab[ 1 ] ).`,
  `flag = foo( ) IS INITIAL OR ( a > b AND a < c ).`,
  `row-flag = a > b.`,
];

statementVersionOk(booleanValues.map(abap => ({abap, rel: Release.Newest})), "MOVE Boolean value expression", Statements.MoveBoolean);
statementVersionFail(booleanValues.map(abap => ({abap, rel: Release.v816})), "MOVE Boolean value expression");

statementExpectFail([
  `flag ?= a > b.`,
  `flag += a > b.`,
  `MOVE a > b TO flag.`,
  `flag = a > b > c.`,
  `flag = a > b AND.`,
  `flag = a b.`,
], "MOVE Boolean value expression");

// THROW, the message and the parameters behind it
statementType([
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER '001' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER 001 ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID sy-msgid NUMBER sy-msgno WITH sy-msgv1 sy-msgv2 ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER 001 WITH 'a' 'b' 'c' 'd' previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER '001' previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' TYPE 'E' NUMBER '001' previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) WITH 'a' previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) WITH previous previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) WITH lcl=>f( ) previous = o value = 2 ) ).`,
  `x = SWITCH #( x WHEN 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER '001' previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW RESUMABLE lcx( MESSAGE ID '00' NUMBER '001' previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW SHORTDUMP lcx( MESSAGE ID '00' NUMBER '001' previous = o ) ).`,
], "MOVE THROW MESSAGE", Statements.Move);

statementVersion([
  {abap: `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( USING MESSAGE ) ).`, rel: Release.v752},
  {abap: `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( USING MESSAGE previous = o ) ).`, rel: Release.v752},
  {abap: `x = SWITCH #( x WHEN 1 THEN 2 ELSE THROW lcx( USING MESSAGE previous = o ) ).`, rel: Release.v752},
  {abap: `x = COND #( WHEN x = 1 THEN 2 ELSE THROW SHORTDUMP lcx( USING MESSAGE ) ).`, rel: Release.v752},
], "MOVE THROW USING MESSAGE", Statements.Move);

statementExpectFail([
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' TYPE 'E' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' TYPE 'E' WITH 'a' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER '001' TYPE 'E' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID lcl=>f( ) NUMBER '001' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER 1 + 1 ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE ID '00' NUMBER '001' EXPORTING previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) EXPORTING previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) WITH 'a' EXPORTING previous = o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) o ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( MESSAGE e001(00) WITH 'a' 'b' 'c' 'd' 'e' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( previous = o MESSAGE e001(00) ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( previous = o USING MESSAGE ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( USING MESSAGE WITH 'a' ) ).`,
  `x = COND #( WHEN x = 1 THEN 2 ELSE THROW lcx( USING MESSAGE EXPORTING previous = o ) ).`,
], "MOVE THROW MESSAGE");

statementExpectFail([
  "n = CAST ty( ref )->*[ 1 ].",
  "n = get_ref( )->*[ 1 ].",
  "n = CAST ty( ref )->*-('COMP').",
  "n = CAST ty( ref )->*-comp+1(2)+1(1).",
  "n = CAST ty( ref )->*+1(2)-comp.",
], "MOVE dereferenced CAST");
