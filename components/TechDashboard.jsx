import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, SafeAreaView, TextInput } from 'react-native';

export default function TechDashboard({ supabase, loggedInUser, handleLogout }) {
  const [myTasks, setMyTasks] = useState([]);
  const [usedParts, setUsedParts] = useState({});

  const fetchTasks = async () => {
    const { data } = await supabase.from('repairs').select('*').eq('technician_id', loggedInUser.id).order('created_at', { ascending: false });
    setMyTasks(data || []);
  };

  useEffect(() => { fetchTasks(); }, []);

  const updateTask = async (taskId, newStatus, userId) => {
    await supabase.from('repairs').update({ status: newStatus }).eq('id', taskId);
    await supabase.from('notifications').insert([{ user_id: userId, message: `ช่างซ่อมได้อัปเดตสถานะงานเป็น: ${newStatus}` }]);
    fetchTasks();
    alert(`อัปเดตสถานะงานเป็น ${newStatus} แล้ว`);
  };

  const saveParts = async (taskId) => {
    if (!usedParts[taskId]) return;
    await supabase.from('repairs').update({ used_parts: usedParts[taskId] }).eq('id', taskId);
    alert('บันทึกรายการเบิกอะไหล่เรียบร้อยแล้ว');
    fetchTasks();
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>หน้าช่างซ่อม: {loggedInUser?.first_name}</Text>
          <Text style={{ fontSize: 13, color: '#666' }}>ระบบรับงานซ่อมบำรุง</Text>
        </View>
        <TouchableOpacity onPress={handleLogout}><Text style={styles.logoutText}>ออกจากระบบ</Text></TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {myTasks.length === 0 ? <Text style={{ textAlign: 'center', marginTop: 20, color: '#888' }}>คุณยังไม่มีงานที่ได้รับมอบหมาย</Text> : null}
        
        {myTasks.map(task => (
          <View key={task.id} style={styles.card}>
            <Text style={styles.cardTitle}>{task.equipment_name}</Text>
            <Text style={styles.cardSub}>สถานที่: {task.department}</Text>
            <Text style={styles.cardSub}>อาการที่พบ: {task.description}</Text>
            <Text style={[styles.cardSub, { fontWeight: 'bold', color: '#fd7e14' }]}>สถานะ: {task.status}</Text>
            
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 15 }}>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#fd7e14', flex: 1, marginRight: 5 }]} onPress={() => updateTask(task.id, 'กำลังซ่อม', task.user_id)}>
                <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>เริ่มซ่อม</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.btn, { backgroundColor: '#198754', flex: 1, marginLeft: 5 }]} onPress={() => updateTask(task.id, 'เสร็จแล้ว', task.user_id)}>
                <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>ซ่อมเสร็จ</Text>
              </TouchableOpacity>
            </View>

            {/* ส่วนของการเบิกอะไหล่ */}
            {task.status === 'เสร็จแล้ว' && !task.used_parts && (
              <View style={{ marginTop: 15, padding: 12, backgroundColor: '#f8f9fa', borderRadius: 8, borderWidth: 1, borderColor: '#e9ecef' }}>
                <Text style={{ fontWeight: 'bold', marginBottom: 5, color: '#444' }}>📦 ระบุรายการเบิกอะไหล่ (Inventory)</Text>
                <TextInput style={styles.input} placeholder="เช่น สายไฟ 5 เมตร, หลอดไฟ 2 หลอด" value={usedParts[task.id] || ''} onChangeText={(text) => setUsedParts({...usedParts, [task.id]: text})} />
                <TouchableOpacity style={[styles.btn, { backgroundColor: '#0d6efd' }]} onPress={() => saveParts(task.id)}>
                  <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>บันทึกเข้าคลัง</Text>
                </TouchableOpacity>
              </View>
            )}

            {task.used_parts && <Text style={{ marginTop: 10, color: '#444' }}>⚙️ อะไหล่ที่เบิกใช้: {task.used_parts}</Text>}
            {task.rating && <Text style={{ marginTop: 5, color: '#198754', fontWeight: 'bold' }}>⭐ เรทติ้งจากผู้ใช้: {task.rating}/5 ดาว</Text>}
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f2f5' },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, backgroundColor: 'white', borderBottomWidth: 1, borderColor: '#ddd' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  logoutText: { color: '#dc3545', fontWeight: 'bold' },
  content: { padding: 16 },
  card: { backgroundColor: 'white', padding: 16, borderRadius: 12, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  cardSub: { fontSize: 13, color: '#555', marginBottom: 2 },
  input: { borderWidth: 1, borderColor: '#ddd', borderRadius: 8, padding: 10, marginVertical: 8, backgroundColor: 'white' },
  btn: { paddingVertical: 10, paddingHorizontal: 12, borderRadius: 8 },
});