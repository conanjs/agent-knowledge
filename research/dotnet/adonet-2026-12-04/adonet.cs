#:property PublishAot=false
// T-92 lab, 2026-12-04: what System.Data.Common itself does, checked with a do-nothing "Mini" provider that only logs
// calls. Mini has no database, no pool and no real transactions: it shows the base classes' default behaviour
// (async defaults, Dispose, batching, DbDataSource, DbProviderFactories, connection-string builder, DataTableReader).
using System.Collections;
using System.Data;
using System.Data.Common;
using System.Diagnostics.CodeAnalysis;

Console.WriteLine($"runtime {Environment.Version}; os {System.Runtime.InteropServices.RuntimeInformation.OSDescription}");

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 1. DbProviderFactories");
try { DbProviderFactories.GetFactory("Mini.Data"); Console.WriteLine("   GetFactory before RegisterFactory: found"); }
catch (Exception e) { Console.WriteLine($"   GetFactory before RegisterFactory: {e.GetType().Name}: {e.Message}"); }
Console.WriteLine($"   registered invariant names at start: [{string.Join(", ", DbProviderFactories.GetProviderInvariantNames())}]");
DbProviderFactories.RegisterFactory("Mini.Data", MiniFactory.Instance);
var factory = DbProviderFactories.GetFactory("Mini.Data");
Console.WriteLine($"   after RegisterFactory: {factory.GetType().Name}; GetFactoryClasses rows={DbProviderFactories.GetFactoryClasses().Rows.Count}");
Console.WriteLine($"   CanCreateBatch={factory.CanCreateBatch} CanCreateCommandBuilder={factory.CanCreateCommandBuilder}");

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 2. async methods a provider does not override run synchronously");
var conn = (MiniConnection)factory.CreateConnection()!;
conn.ConnectionString = "Data Source=mem";
var openTask = conn.OpenAsync();
Console.WriteLine($"   OpenAsync returned IsCompleted={openTask.IsCompleted}; Open ran on the caller's thread: {MiniLog.LastOpenThread == Environment.CurrentManagedThreadId}");
await openTask;
await conn.CloseAsync();
using (var cts = new CancellationTokenSource())
{
    cts.Cancel();
    var opens = MiniLog.Opens;
    var t = conn.OpenAsync(cts.Token);
    Console.WriteLine($"   OpenAsync(canceled token): IsCanceled={t.IsCanceled}; Open called: {MiniLog.Opens != opens}");
}
conn.Open();
var cmd = conn.CreateCommand();
cmd.CommandText = "noop";
var execTask = cmd.ExecuteNonQueryAsync();
Console.WriteLine($"   ExecuteNonQueryAsync IsCompleted={execTask.IsCompleted} result={await execTask}");
var scalarTask = cmd.ExecuteScalarAsync();
Console.WriteLine($"   ExecuteScalarAsync IsCompleted={scalarTask.IsCompleted}");
var readerTask = cmd.ExecuteReaderAsync();
Console.WriteLine($"   ExecuteReaderAsync IsCompleted={readerTask.IsCompleted}");
await (await readerTask).DisposeAsync();
var txTask = conn.BeginTransactionAsync();
Console.WriteLine($"   BeginTransactionAsync IsCompleted={txTask.IsCompleted}");
var tx = await txTask;
Console.WriteLine($"   DbTransaction.SupportsSavepoints={tx.SupportsSavepoints}");
try { tx.Save("sp1"); Console.WriteLine("   Save: ok"); } catch (Exception e) { Console.WriteLine($"   Save(\"sp1\"): {e.GetType().Name}"); }
tx.Rollback();

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 3. Dispose: the base class does not Close for you");
Console.WriteLine($"   before Dispose: State={conn.State}, Close calls so far={MiniLog.Closes}");
var closes = MiniLog.Closes;
conn.Dispose();
Console.WriteLine($"   after Dispose on a provider that does not override Dispose(bool): State={conn.State}, Close called={MiniLog.Closes != closes}");
var conn2 = new MiniConnection(closeOnDispose: true) { ConnectionString = "Data Source=mem" };
conn2.Open();
closes = MiniLog.Closes;
await conn2.DisposeAsync();
Console.WriteLine($"   DisposeAsync on a provider whose Dispose(bool) calls Close: State={conn2.State}, Close called={MiniLog.Closes != closes}");

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 4. batching defaults");
var conn3 = new MiniConnection();
Console.WriteLine($"   DbConnection.CanCreateBatch={conn3.CanCreateBatch}");
try { conn3.CreateBatch(); Console.WriteLine("   CreateBatch: ok"); } catch (Exception e) { Console.WriteLine($"   CreateBatch: {e.GetType().Name}"); }

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 5. DbDataSource from DbProviderFactory.CreateDataSource (the default implementation)");
MiniLog.Reset();
await using (var ds = factory.CreateDataSource("Data Source=mem"))
{
    Console.WriteLine($"   data source type: {ds.GetType().Name}; ConnectionString={ds.ConnectionString}");
    using (var c = ds.CreateCommand("noop"))
    {
        Console.WriteLine($"   CreateCommand → {c.GetType().Name}; connections created so far={MiniLog.Created}");
        c.ExecuteNonQuery();
        Console.WriteLine($"   after 1st ExecuteNonQuery: created={MiniLog.Created} opens={MiniLog.Opens} closes={MiniLog.Closes} disposes={MiniLog.Disposes}");
        c.ExecuteNonQuery();
        Console.WriteLine($"   after 2nd ExecuteNonQuery: created={MiniLog.Created} opens={MiniLog.Opens} closes={MiniLog.Closes} disposes={MiniLog.Disposes}");
        using (var r = c.ExecuteReader()) Console.WriteLine($"   reading: opens={MiniLog.Opens} closes={MiniLog.Closes} behavior passed={MiniLog.LastBehavior}");
        Console.WriteLine($"   after reader disposed: closes={MiniLog.Closes}");
        try { _ = c.Connection; Console.WriteLine("   command.Connection: ok"); } catch (Exception e) { Console.WriteLine($"   command.Connection get: {e.GetType().Name}"); }
        try { c.Transaction = null; Console.WriteLine("   command.Transaction set: ok"); } catch (Exception e) { Console.WriteLine($"   command.Transaction set: {e.GetType().Name}"); }
    }
    Console.WriteLine($"   after command disposed: disposes={MiniLog.Disposes}");
    using (var oc = ds.OpenConnection()) Console.WriteLine($"   OpenConnection → State={oc.State}");
}

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 6. DbConnectionStringBuilder");
var b = new DbConnectionStringBuilder { ConnectionString = "Server=db1;Database=shop" };
b["password"] = "p;w=d";
b["Application Name"] = "it's";
Console.WriteLine($"   keys case-insensitive: b[\"SERVER\"]={b["SERVER"]}");
Console.WriteLine($"   built: {b.ConnectionString}");
var b1 = new DbConnectionStringBuilder { ConnectionString = "Server=db1;Database=shop" };
var b2 = new DbConnectionStringBuilder { ConnectionString = "database=shop; server=db1" };
Console.WriteLine($"   \"{b1.ConnectionString}\" vs \"{b2.ConnectionString}\": strings equal={b1.ConnectionString == b2.ConnectionString}, EquivalentTo={b1.EquivalentTo(b2)}");
try { _ = new DbConnectionStringBuilder { ConnectionString = "Server=db1;Database" }; Console.WriteLine("   malformed: accepted"); }
catch (Exception e) { Console.WriteLine($"   malformed \"Server=db1;Database\": {e.GetType().Name}"); }

// ---------------------------------------------------------------------------------------------------------------
Console.WriteLine("== 7. DbDataReader null handling (DataTableReader, the DbDataReader in System.Data)");
var table = new DataTable("t");
table.Columns.Add("Id", typeof(int));
table.Columns.Add("Name", typeof(string));
table.Rows.Add(1, "alice");
table.Rows.Add(2, DBNull.Value);
using (DbDataReader rd = table.CreateDataReader())
{
    Console.WriteLine($"   GetOrdinal(\"NAME\")={rd.GetOrdinal("NAME")} (case-insensitive lookup)");
    while (rd.Read())
    {
        var id = rd.GetInt32(0);
        var isNull = rd.IsDBNull(1);
        object raw = rd["Name"];
        string getString; try { getString = rd.GetString(1); } catch (Exception e) { getString = e.GetType().Name; }
        string gfv; try { gfv = rd.GetFieldValue<string>(1) ?? "(null)"; } catch (Exception e) { gfv = e.GetType().Name; }
        Console.WriteLine($"   row {id}: IsDBNull={isNull} reader[\"Name\"] is {(raw is DBNull ? "DBNull.Value" : raw is null ? "null" : "\"" + raw + "\"")}; GetString → {getString}; GetFieldValue<string> → {gfv}");
    }
}

// ===============================================================================================================
static class MiniLog
{
    public static int Created, Opens, Closes, Disposes, LastOpenThread;
    public static CommandBehavior LastBehavior;
    public static void Reset() { Created = Opens = Closes = Disposes = 0; }
}

sealed class MiniFactory : DbProviderFactory
{
    public static readonly MiniFactory Instance = new();
    public override DbConnection CreateConnection() => new MiniConnection();
    public override DbCommand CreateCommand() => new MiniCommand();
    public override DbParameter CreateParameter() => new MiniParameter();
    public override DbConnectionStringBuilder CreateConnectionStringBuilder() => new();
}

sealed class MiniConnection : DbConnection
{
    readonly bool _closeOnDispose;
    ConnectionState _state = ConnectionState.Closed;
    public MiniConnection(bool closeOnDispose = false) { _closeOnDispose = closeOnDispose; MiniLog.Created++; }
    [AllowNull] public override string ConnectionString { get; set; } = "";
    public override string Database => "mem";
    public override string DataSource => "mem";
    public override string ServerVersion => "0";
    public override ConnectionState State => _state;
    public override void ChangeDatabase(string databaseName) { }
    public override void Open() { MiniLog.Opens++; MiniLog.LastOpenThread = Environment.CurrentManagedThreadId; Thread.Sleep(50); _state = ConnectionState.Open; }
    public override void Close() { MiniLog.Closes++; _state = ConnectionState.Closed; }
    protected override DbTransaction BeginDbTransaction(IsolationLevel isolationLevel) => new MiniTransaction(this, isolationLevel);
    protected override DbCommand CreateDbCommand() => new MiniCommand { Connection = this };
    protected override DbProviderFactory DbProviderFactory => MiniFactory.Instance;
    protected override void Dispose(bool disposing)
    {
        MiniLog.Disposes++;
        if (disposing && _closeOnDispose) Close();
        base.Dispose(disposing);
    }
}

sealed class MiniTransaction(MiniConnection c, IsolationLevel level) : DbTransaction
{
    protected override DbConnection DbConnection => c;
    public override IsolationLevel IsolationLevel => level;
    public override void Commit() { }
    public override void Rollback() { }
}

sealed class MiniCommand : DbCommand
{
    readonly MiniParameterCollection _parameters = new();
    [AllowNull] public override string CommandText { get; set; } = "";
    public override int CommandTimeout { get; set; } = 30;
    public override CommandType CommandType { get; set; } = CommandType.Text;
    public override bool DesignTimeVisible { get; set; }
    public override UpdateRowSource UpdatedRowSource { get; set; }
    protected override DbConnection? DbConnection { get; set; }
    protected override DbParameterCollection DbParameterCollection => _parameters;
    protected override DbTransaction? DbTransaction { get; set; }
    public override void Cancel() { }
    public override int ExecuteNonQuery() { Thread.Sleep(20); return 1; }
    public override object? ExecuteScalar() => 1;
    public override void Prepare() { }
    protected override DbParameter CreateDbParameter() => new MiniParameter();
    protected override DbDataReader ExecuteDbDataReader(CommandBehavior behavior)
    {
        MiniLog.LastBehavior = behavior;
        var t = new DataTable(); t.Columns.Add("x", typeof(int)); t.Rows.Add(1);
        var conn = DbConnection;
        return new ClosingReader(t.CreateDataReader(), behavior.HasFlag(CommandBehavior.CloseConnection) ? conn : null);
    }
}

// Closes the connection when the reader closes, as real providers do for CommandBehavior.CloseConnection.
sealed class ClosingReader(DataTableReader inner, DbConnection? toClose) : DbDataReader
{
    public override void Close() { inner.Close(); toClose?.Close(); }
    protected override void Dispose(bool disposing) { if (disposing) Close(); base.Dispose(disposing); }
    public override object this[int ordinal] => inner[ordinal];
    public override object this[string name] => inner[name];
    public override int Depth => inner.Depth;
    public override int FieldCount => inner.FieldCount;
    public override bool HasRows => inner.HasRows;
    public override bool IsClosed => inner.IsClosed;
    public override int RecordsAffected => inner.RecordsAffected;
    public override bool GetBoolean(int o) => inner.GetBoolean(o);
    public override byte GetByte(int o) => inner.GetByte(o);
    public override long GetBytes(int o, long d, byte[]? b, int bo, int l) => inner.GetBytes(o, d, b, bo, l);
    public override char GetChar(int o) => inner.GetChar(o);
    public override long GetChars(int o, long d, char[]? b, int bo, int l) => inner.GetChars(o, d, b, bo, l);
    public override string GetDataTypeName(int o) => inner.GetDataTypeName(o);
    public override DateTime GetDateTime(int o) => inner.GetDateTime(o);
    public override decimal GetDecimal(int o) => inner.GetDecimal(o);
    public override double GetDouble(int o) => inner.GetDouble(o);
    public override IEnumerator GetEnumerator() => inner.GetEnumerator();
    [return: DynamicallyAccessedMembers(DynamicallyAccessedMemberTypes.PublicFields | DynamicallyAccessedMemberTypes.PublicProperties)]
    public override Type GetFieldType(int o) => inner.GetFieldType(o);
    public override float GetFloat(int o) => inner.GetFloat(o);
    public override Guid GetGuid(int o) => inner.GetGuid(o);
    public override short GetInt16(int o) => inner.GetInt16(o);
    public override int GetInt32(int o) => inner.GetInt32(o);
    public override long GetInt64(int o) => inner.GetInt64(o);
    public override string GetName(int o) => inner.GetName(o);
    public override int GetOrdinal(string n) => inner.GetOrdinal(n);
    public override string GetString(int o) => inner.GetString(o);
    public override object GetValue(int o) => inner.GetValue(o);
    public override int GetValues(object[] v) => inner.GetValues(v);
    public override bool IsDBNull(int o) => inner.IsDBNull(o);
    public override bool NextResult() => inner.NextResult();
    public override bool Read() => inner.Read();
}

sealed class MiniParameter : DbParameter
{
    public override DbType DbType { get; set; } = DbType.String;
    public override ParameterDirection Direction { get; set; } = ParameterDirection.Input;
    public override bool IsNullable { get; set; }
    [AllowNull] public override string ParameterName { get; set; } = "";
    public override int Size { get; set; }
    [AllowNull] public override string SourceColumn { get; set; } = "";
    public override bool SourceColumnNullMapping { get; set; }
    public override object? Value { get; set; }
    public override void ResetDbType() => DbType = DbType.String;
}

sealed class MiniParameterCollection : DbParameterCollection
{
    readonly List<DbParameter> _items = new();
    public override int Count => _items.Count;
    public override object SyncRoot => _items;
    public override int Add(object value) { _items.Add((DbParameter)value); return _items.Count - 1; }
    public override void AddRange(Array values) { foreach (var v in values) Add(v!); }
    public override void Clear() => _items.Clear();
    public override bool Contains(object value) => _items.Contains((DbParameter)value);
    public override bool Contains(string value) => IndexOf(value) >= 0;
    public override void CopyTo(Array array, int index) => ((ICollection)_items).CopyTo(array, index);
    public override IEnumerator GetEnumerator() => _items.GetEnumerator();
    public override int IndexOf(object value) => _items.IndexOf((DbParameter)value);
    public override int IndexOf(string parameterName) => _items.FindIndex(p => p.ParameterName == parameterName);
    public override void Insert(int index, object value) => _items.Insert(index, (DbParameter)value);
    public override void Remove(object value) => _items.Remove((DbParameter)value);
    public override void RemoveAt(int index) => _items.RemoveAt(index);
    public override void RemoveAt(string parameterName) => _items.RemoveAt(IndexOf(parameterName));
    protected override DbParameter GetParameter(int index) => _items[index];
    protected override DbParameter GetParameter(string parameterName) => _items[IndexOf(parameterName)];
    protected override void SetParameter(int index, DbParameter value) => _items[index] = value;
    protected override void SetParameter(string parameterName, DbParameter value) => _items[IndexOf(parameterName)] = value;
}
