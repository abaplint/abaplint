import {statementExpectFail, statementType} from "../_utils";
import * as Statements from "../../../src/abap/2_statements/statements";

statementType([
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL ).",
  "ls_db = CORRESPONDING #( ls_upd using control ).",
  "ls_db = CORRESPONDING #( BASE ( ls_db ) ls_upd USING CONTROL ).",
  "ls_db = CORRESPONDING #( APPENDING ( ls_db ) ls_upd USING CONTROL ).",
  "ls_db = CORRESPONDING #( APPENDING BASE ( ls_db ) ls_upd USING CONTROL ).",
  "ls_db = CORRESPONDING #( EXACT ls_upd USING CONTROL ).",
  "lt_db = CORRESPONDING #( lt_upd DISCARDING DUPLICATES USING CONTROL ).",
  "lt_db = CORRESPONDING #( EXACT lt_upd DISCARDING DUPLICATES USING CONTROL ).",
  "lt_db = CORRESPONDING #( lt_upd DISCARDING DUPLICATES USING CONTROL MAPPING a = b EXCEPT c ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING a = b ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING a = b c = d ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING a = %control-b c = %data-b ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING ( s = %data MAPPING a = b EXCEPT c ) d = e ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING t = t DISCARDING DUPLICATES ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING a = b EXCEPT c d ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING a = b EXCEPT * ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL EXCEPT c d ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL EXCEPT * ).",
  "ls_db = CORRESPONDING #( ref->* USING CONTROL ).",
  "ls_db = CORRESPONDING lcl=>ty_db( ls_upd USING CONTROL ).",
  "DATA(ls_db) = CORRESPONDING ty_db( ls_upd USING CONTROL MAPPING a = b ).",
  "lt_db = VALUE #( ( CORRESPONDING #( ls_upd USING CONTROL ) ) ( CORRESPONDING #( ls_upd USING CONTROL EXCEPT a ) ) ).",
  "lt_db = VALUE #( FOR row IN lt_upd ( CORRESPONDING #( row USING CONTROL MAPPING a = b ) ) ).",
  "ls_db = VALUE #( BASE CORRESPONDING #( ls_upd USING CONTROL ) a = 1 ).",
], "CORRESPONDING, USING CONTROL", Statements.Move);

statementType([
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL ).",
  "ls_upd = CORRESPONDING #( BASE ( ls_upd ) ls_db CHANGING CONTROL MAPPING a = b ).",
  "ls_upd = CORRESPONDING #( APPENDING ( ls_upd ) ls_db CHANGING CONTROL MAPPING a = b ).",
  "ls_upd = CORRESPONDING #( EXACT ls_db CHANGING CONTROL MAPPING a = b ).",
  "lt_upd = CORRESPONDING #( lt_db DISCARDING DUPLICATES CHANGING CONTROL MAPPING a = b ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL MAPPING a = b c = d ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL MAPPING ( %data = s MAPPING a = b ) ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL MAPPING %control = s ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL MAPPING a = b EXCEPT c ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL MAPPING a = b EXCEPT * ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL EXCEPT c %control ).",
  "ls_upd = CORRESPONDING #( ls_db CHANGING CONTROL EXCEPT * ).",
], "CORRESPONDING, CHANGING CONTROL", Statements.Move);

statementType([
  "t = CORRESPONDING #( t FROM w USING control = a ).",
  "t = CORRESPONDING #( t FROM w USING KEY control control = a using = b ).",
  "t = CORRESPONDING #( t FROM w USING k = k MAPPING control = using ).",
  "t = CORRESPONDING #( t USING CONTROL FROM w USING k = k ).",
  "t = CORRESPONDING #( t USING CONTROL FROM w USING KEY k k = k MAPPING a = b EXCEPT c ).",
  "t = CORRESPONDING #( t CHANGING CONTROL FROM w USING k = k ).",
], "CORRESPONDING, CONTROL and a lookup table", Statements.Move);

statementType([
  "y = CORRESPONDING #( using ).",
  "y = CORRESPONDING #( using USING CONTROL ).",
  "y = CORRESPONDING #( control USING CONTROL ).",
  "y = CORRESPONDING #( changing CHANGING CONTROL ).",
  "y = CORRESPONDING #( x MAPPING control = using using = control ).",
  "y = CORRESPONDING #( x MAPPING a = using control = changing ).",
  "y = CORRESPONDING #( x USING CONTROL MAPPING using = control control = using ).",
  "y = CORRESPONDING #( x EXCEPT using control ).",
  "y = CORRESPONDING #( x USING CONTROL EXCEPT using control ).",
], "CORRESPONDING, data objects and components called using, changing and control", Statements.Move);

statementType([
  "lcl=>run( CORRESPONDING #( ls_upd USING CONTROL ) ).",
  "lcl=>run( rows = CORRESPONDING #( lt_upd USING CONTROL MAPPING a = b ) ).",
], "method call, USING CONTROL", Statements.Call);

statementType([
  "APPEND CORRESPONDING #( ls_upd USING CONTROL MAPPING a = b ) TO lt_db.",
], "APPEND, USING CONTROL", Statements.Append);

statementType([
  "INSERT ztravel FROM @( CORRESPONDING #( ls_upd USING CONTROL MAPPING a = b ) ).",
  "INSERT ztravel FROM TABLE @( CORRESPONDING #( lt_upd USING CONTROL ) ).",
], "INSERT dbtab, USING CONTROL", Statements.InsertDatabase);

statementType([
  "MODIFY ENTITIES OF zr_travel ENTITY travel UPDATE FROM CORRESPONDING #( lt_db CHANGING CONTROL MAPPING a = b ).",
], "MODIFY ENTITIES, CHANGING CONTROL", Statements.ModifyEntities);

statementExpectFail([
  "ls_db = CORRESPONDING #( ls_upd USING ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL EXCEPT ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL USING CONTROL ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL CHANGING CONTROL ).",
  "ls_db = CORRESPONDING #( ls_upd CHANGING CONTROL USING CONTROL ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL BASE ( ls_db ) ).",
  "lt_db = CORRESPONDING #( lt_upd USING CONTROL DISCARDING DUPLICATES ).",
  "ls_db = CORRESPONDING #( ls_upd MAPPING a = b USING CONTROL ).",
  "ls_upd = CORRESPONDING #( ls_db MAPPING a = b CHANGING CONTROL ).",
  "ls_db = CORRESPONDING #( ls_upd USING CONTROL MAPPING FROM ENTITY ).",
  "ls_db = CORRESPONDING #( ls_upd CHANGING CONTROL MAPPING FROM ENTITY ).",
  "ls_db = CORRESPONDING #( ls_upd MAPPING FROM ENTITY CHANGING CONTROL ).",
  "ls_db = CORRESPONDING #( ls_upd MAPPING FROM ENTITY USING CONTROL EXCEPT a ).",
  "ls_db = CORRESPONDING #( ls_upd MAPPING FROM ENTITY USING CONTROL MAPPING a = b ).",
  "t = CORRESPONDING #( t FROM w USING k = k USING CONTROL ).",
  "t = CORRESPONDING #( t FROM w USING k = k CHANGING CONTROL ).",
  "MOVE-CORRESPONDING ls_upd TO ls_db USING CONTROL.",
  "MOVE-CORRESPONDING ls_db TO ls_upd CHANGING CONTROL.",
], "CORRESPONDING, USING CONTROL and CHANGING CONTROL at another position");
