import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, SafeAreaView, ActivityIndicator, Image, TextInput, Modal, Dimensions } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { PieChart, BarChart } from 'react-native-chart-kit';

const screenWidth = Dimensions.get('window').width;

export default function AdminDashboard({ supabase, loggedInUser, handleLogout }) {
  const [adminTab, setAdminTab] = useState('repairs'); // repairs | stats | users | news
  const [isLoading, setIsLoading] = useState(false);

  const [allRepairs, setAllRepairs] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [technicians, setTechnicians] = useState([]);
  const [searchUser, setSearchUser] = useState('');

  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatRepairId, setChatRepairId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');

  // News Post States
  const [newsTitle, setNewsTitle] = useState('');
  const [newsContent, setNewsContent] = useState('');

  const fetchData = async () => {
    setIsLoading(true);
    try {
      // ดึงงานซ่อมและเชื่อมกับโปรไฟล์คนแจ้ง
      const { data: repairsData } = await supabase
        .from('repairs')
        .select('*, user:user_id(first_name, last_name, phone, gender)')
        .order('created_at', { ascending: false });
      setAllRepairs(repairsData || []);

      // ดึงผู้ใช้งานทั้งหมดมาจัดการสิทธิ์
      const { data: usersData } = await supabase
        .from('profiles')
        .select('*')
        .order('created_at', { ascending: false });
      setAllUsers(usersData || []);
      setTechnicians(usersData?.filter(u => u.role === 'technician') || []);
    } catch (error) {
      alert('โหลดข้อมูลผิดพลาด');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [adminTab]);

  // ระบบ แบน/ปลดแบน
  const toggleBanUser = async (userId, currentStatus) => {
    const newStatus = currentStatus === 'banned' ? 'active' : 'banned';
    try {
      await supabase.from('profiles').update({ account_status: newStatus }).eq('id', userId);
      setAllUsers(allUsers.map(u => u.id === userId ? { ...u, account_status: newStatus } : u));
      alert(`อัปเดตสถานะเป็น ${newStatus} แล้ว`);
    } catch (error) { alert('เกิดข้อผิดพลาด'); }
  };

  // เปลี่ยน Role ผู้ใช้
  const updateRole = async (userId, newRole) => {
    try {
      await supabase.from('profiles').update({ role: newRole }).eq('id', userId);
      fetchData();
      alert('เปลี่ยนสิทธิ์ผู้ใช้งานเรียบร้อยแล้ว');
    } catch (error) { alert('อัปเดตสิทธิ์ล้มเหลว'); }
  };

  // มอบหมายงานให้ช่าง
  const assignTech = async (repairId, techId, originalUserId) => {
    if(!techId) return;
    try {
      await supabase.from('repairs').update({ technician_id: techId, status: 'กำลังซ่อม' }).eq('id', repairId);
      // ยิงแจ้งเตือน
      await supabase.from('notifications').insert([
        { user_id: techId, message: 'คุณได้รับมอบหมายงานซ่อมใหม่!' },
        { user_id: originalUserId, message: 'ใบแจ้งซ่อมของคุณถูกมอบหมายให้ช่างแล้ว' }
      ]);
      fetchData();
      alert('มอบหมายช่างสำเร็จ');
    } catch (error) { alert('มอบหมายงานล้มเหลว'); }
  };

  const updateRepairStatus = async (repairId, newStatus, userId) => {
    try {
      await supabase.from('repairs').update({ status: newStatus }).eq('id', repairId);
      await supabase.from('notifications').insert([{ user_id: userId, message: `สถานะใบแจ้งซ่อมของคุณเปลี่ยนเป็น: ${newStatus}` }]);
      fetchData();
    } catch (error) { alert('อัปเดตล้มเหลว'); }
  };

  // โพสต์ข่าว
  const handlePostNews = async () => {
    if (!newsTitle || !newsContent) return alert('กรอกข้อมูลข่าวให้ครบ');
    try {
      await supabase.from('news').insert([{ title: newsTitle, content: newsContent, author_id: loggedInUser.id }]);
      alert('ประกาศข่าวสารสำเร็จ!');
      setNewsTitle(''); setNewsContent('');
    } catch (error) { alert('ประกาศข่าวล้มเหลว'); }
  };

  const openChat = async (repairId) => {
    setChatRepairId(repairId);
    setIsChatOpen(true);
    fetchMessages(repairId);
  };

  const fetchMessages = async (repairId) => {
    const { data } = await supabase.from('repair_chats').select('*, profiles(first_name)').eq('repair_id', repairId).order('created_at', { ascending: true });
    setChatMessages(data || []);
  };

  const sendMessage = async () => {
    if (!newMessage.trim()) return;
    try {
      await supabase.from('repair_chats').insert([{ repair_id: chatRepairId, sender_id: loggedInUser.id, message: newMessage }]);
      setNewMessage('');
      fetchMessages(chatRepairId);
    } catch (error) { alert('ส่งข้อความล้มเหลว'); }
  };

  const filteredUsers = allUsers.filter(u => u.username.includes(searchUser) || u.first_name?.includes(searchUser));

  const getStatusChartData = () => {
    const pending = allRepairs.filter(r => r.status === 'รอดำเนินการ').length;
    const doing = allRepairs.filter(r => r.status === 'กำลังซ่อม').length;
    const done = allRepairs.filter(r => r.status === 'เสร็จแล้ว').length;
    return [
      { name: 'รอดำเนินการ', count: pending, color: '#6c757d', legendFontColor: '#333', legendFontSize: 13 },
      { name: 'กำลังซ่อม', count: doing, color: '#fd7e14', legendFontColor: '#333', legendFontSize: 13 },
      { name: 'เสร็จแล้ว', count: done, color: '#198754', legendFontColor: '#333', legendFontSize: 13 },
    ];
  };

  const getMonthlyChartData = () => {
    const monthCounts = new Array(12).fill(0);
    allRepairs.forEach(r => {
      const m = new Date(r.created_at).getMonth();
      monthCounts[m] += 1;
    });
    return {
      labels: ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'],
      datasets: [{ data: monthCounts }]
    };
  };

  const getGenderChartData = () => {
    const male = allUsers.filter(u => u.gender === 'ชาย').length;
    const female = allUsers.filter(u => u.gender === 'หญิง').length;
    const other = allUsers.filter(u => u.gender === 'อื่นๆ').length;
    return [
      { name: 'ชาย', count: male, color: '#0d6efd', legendFontColor: '#333', legendFontSize: 13 },
      { name: 'หญิง', count: female, color: '#e83e8c', legendFontColor: '#333', legendFontSize: 13 },
      { name: 'อื่นๆ', count: other, color: '#ffc107', legendFontColor: '#333', legendFontSize: 13 },
    ];
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>ผู้ดูแลระบบ: {loggedInUser?.first_name}</Text>
          <Text style={{ fontSize: 13, color: '#666' }}>ระบบจัดการ Enterprise</Text>
        </View>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={styles.logoutText}>ออกจากระบบ</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabBtn, adminTab === 'repairs' && styles.activeTab]} onPress={() => setAdminTab('repairs')}>
          <Text style={adminTab === 'repairs' ? styles.activeText : styles.tabText}>งานซ่อม/แชท</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, adminTab === 'stats' && styles.activeTab]} onPress={() => setAdminTab('stats')}>
          <Text style={adminTab === 'stats' ? styles.activeText : styles.tabText}>สถิติ</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, adminTab === 'users' && styles.activeTab]} onPress={() => setAdminTab('users')}>
          <Text style={adminTab === 'users' ? styles.activeText : styles.tabText}>จัดการผู้ใช้</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabBtn, adminTab === 'news' && styles.activeTab]} onPress={() => setAdminTab('news')}>
          <Text style={adminTab === 'news' ? styles.activeText : styles.tabText}>ข่าวสาร</Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {isLoading ? <ActivityIndicator size="large" color="#0d6efd" /> : (
          <>
            {/* TAB 1: งานซ่อมและมอบหมายช่าง */}
            {adminTab === 'repairs' && (
              allRepairs.map((item) => (
                <View key={item.id} style={styles.card}>
                  <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                    {item.image_url && <Image source={{ uri: item.image_url }} style={styles.thumb} />}
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardTitle}>{item.equipment_name}</Text>
                      <Text style={styles.cardSub}>แผนก: {item.department}</Text>
                      <Text style={styles.cardSub}>ผู้แจ้ง: {item.user?.first_name} ({item.user?.phone})</Text>
                      {item.latitude && item.longitude && (
                        <TouchableOpacity onPress={() => alert(`พิกัดละติจูด: ${item.latitude}\nลองจิจูด: ${item.longitude}`)}>
                          <Text style={{ color: '#0d6efd', marginTop: 4, fontWeight: 'bold' }}>📍 ดูพิกัดแผนที่</Text>
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                  <View style={styles.actionRow}>
                    <View style={styles.pickerWrapper}>
                      <Picker selectedValue={item.status} onValueChange={(val) => updateRepairStatus(item.id, val, item.user_id)} style={{ height: 40 }}>
                        <Picker.Item label="รอดำเนินการ" value="รอดำเนินการ" />
                        <Picker.Item label="กำลังซ่อม" value="กำลังซ่อม" />
                        <Picker.Item label="เสร็จแล้ว" value="เสร็จแล้ว" />
                      </Picker>
                    </View>
                    <TouchableOpacity style={styles.chatBtn} onPress={() => openChat(item.id)}>
                      <Text style={{ color: 'white', fontWeight: 'bold' }}>💬 แชท</Text>
                    </TouchableOpacity>
                  </View>

                  {/* เลือกระบุช่างซ่อม */}
                  <View style={[styles.pickerWrapper, { marginTop: 10 }]}>
                    <Picker selectedValue={item.technician_id || ""} onValueChange={(val) => assignTech(item.id, val, item.user_id)} style={{ height: 40 }}>
                      <Picker.Item label="-- มอบหมายงานให้ช่าง --" value="" color="#999" />
                      {technicians.map(t => <Picker.Item key={t.id} label={`ช่าง: ${t.first_name}`} value={t.id} />)}
                    </Picker>
                  </View>
                </View>
              ))
            )}

            {/* TAB 2: สถิติและ Export */}
            {adminTab === 'stats' && (
              <View>
                <View style={styles.card}>
                  <Text style={styles.chartTitle}>สถานะงานซ่อม (ทั้งหมด)</Text>
                  <PieChart data={getStatusChartData()} width={screenWidth - 60} height={200} chartConfig={{ color: () => `black` }} accessor={"count"} backgroundColor={"transparent"} paddingLeft={"15"} center={[10, 0]} absolute />
                </View>
                <View style={styles.card}>
                  <Text style={styles.chartTitle}>ยอดแจ้งซ่อมรายเดือน (ปีนี้)</Text>
                  <BarChart data={getMonthlyChartData()} width={screenWidth - 60} height={220} yAxisLabel="" chartConfig={{ backgroundColor: '#fff', backgroundGradientFrom: '#fff', backgroundGradientTo: '#fff', decimalPlaces: 0, color: (opacity = 1) => `rgba(13, 110, 253, ${opacity})`, labelColor: () => `#333`, barPercentage: 0.5 }} style={{ marginVertical: 8, borderRadius: 16 }} verticalLabelRotation={30} />
                </View>
                <TouchableOpacity style={[styles.banBtn, { backgroundColor: '#0d6efd', marginTop: 10 }]} onPress={() => alert('ฟังก์ชัน Export กำลังสร้างไฟล์ PDF/Excel...')}>
                  <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>ดาวน์โหลดรายงาน (Export Report)</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* TAB 3: จัดการผู้ใช้ (เพิ่มเปลี่ยน Role) */}
            {adminTab === 'users' && (
              <View>
                <TextInput style={styles.searchInput} placeholder="ค้นหาชื่อ หรือ Username..." value={searchUser} onChangeText={setSearchUser} />
                {filteredUsers.map(u => (
                  <View key={u.id} style={styles.card}>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>{u.first_name} {u.last_name}</Text>
                        <Text style={[styles.cardSub, { color: u.account_status === 'banned' ? 'red' : 'green', fontWeight: 'bold' }]}>
                          สถานะ: {u.account_status === 'banned' ? 'ถูกระงับบัญชี' : 'ปกติ'}
                        </Text>
                        
                        {/* จัดการสิทธิ์การใช้งาน Role */}
                        <View style={[styles.pickerWrapper, { marginTop: 8, marginBottom: 8, marginRight: 10 }]}>
                          <Picker selectedValue={u.role} onValueChange={(val) => updateRole(u.id, val)} style={{ height: 40 }}>
                            <Picker.Item label="ผู้ใช้ทั่วไป (User)" value="user" />
                            <Picker.Item label="ผู้แจ้งข่าว (Reporter)" value="reporter" />
                            <Picker.Item label="ช่างซ่อม (Technician)" value="technician" />
                            <Picker.Item label="แอดมิน (Admin)" value="admin" />
                          </Picker>
                        </View>
                      </View>
                      <TouchableOpacity style={[styles.banBtn, { backgroundColor: u.account_status === 'banned' ? '#198754' : '#dc3545' }]} onPress={() => toggleBanUser(u.id, u.account_status)}>
                        <Text style={{ color: 'white', fontWeight: 'bold' }}>{u.account_status === 'banned' ? 'ปลดแบน' : 'แบนผู้ใช้'}</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}

            {/* TAB 4: โพสต์ข่าวสาร */}
            {adminTab === 'news' && (
              <View style={styles.card}>
                <Text style={styles.chartTitle}>เพิ่มประกาศข่าวสารใหม่</Text>
                <TextInput style={styles.searchInput} placeholder="หัวข้อข่าวสาร" value={newsTitle} onChangeText={setNewsTitle} />
                <TextInput style={[styles.searchInput, { height: 100, textAlignVertical: 'top' }]} placeholder="รายละเอียดประกาศ" multiline value={newsContent} onChangeText={setNewsContent} />
                <TouchableOpacity style={[styles.banBtn, { backgroundColor: '#198754' }]} onPress={handlePostNews}>
                  <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>ประกาศข่าว</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>

      {/* โมดอลแชท */}
      <Modal visible={isChatOpen} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#f8f9fa' }}>
          <View style={styles.chatHeader}>
            <TouchableOpacity onPress={() => setIsChatOpen(false)}><Text style={{ color: '#0d6efd', fontSize: 16 }}>ปิด</Text></TouchableOpacity>
            <Text style={{ fontSize: 16, fontWeight: 'bold' }}>สนทนากับผู้แจ้งซ่อม</Text>
            <TouchableOpacity onPress={() => fetchMessages(chatRepairId)}><Text style={{ color: '#0d6efd', fontSize: 16 }}>รีเฟรช</Text></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 16 }}>
            {chatMessages.map(msg => {
              const isMe = msg.sender_id === loggedInUser.id;
              return (
                <View key={msg.id} style={[styles.msgBubble, isMe ? styles.msgRight : styles.msgLeft]}>
                  {!isMe && <Text style={{ fontSize: 10, color: '#666', marginBottom: 2 }}>{msg.profiles?.first_name}</Text>}
                  <Text style={{ color: isMe ? 'white' : 'black' }}>{msg.message}</Text>
                </View>
              );
            })}
          </ScrollView>
          <View style={styles.chatInputRow}>
            <TextInput style={styles.chatInput} placeholder="พิมพ์ข้อความ..." value={newMessage} onChangeText={setNewMessage} />
            <TouchableOpacity style={styles.sendBtn} onPress={sendMessage}><Text style={{ color: 'white' }}>ส่ง</Text></TouchableOpacity>
          </View>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f0f2f5' },
  header: { flexDirection: 'row', justifyContent: 'space-between', padding: 20, backgroundColor: 'white', borderBottomWidth: 1, borderColor: '#ddd' },
  headerTitle: { fontSize: 18, fontWeight: 'bold' },
  logoutText: { color: '#dc3545', fontWeight: 'bold' },
  tabRow: { flexDirection: 'row', backgroundColor: 'white', borderBottomWidth: 1, borderColor: '#ddd' },
  tabBtn: { flex: 1, padding: 15, alignItems: 'center' },
  activeTab: { borderBottomWidth: 3, borderColor: '#0d6efd' },
  tabText: { color: '#666' },
  activeText: { color: '#0d6efd', fontWeight: 'bold' },
  content: { padding: 16 },
  card: { backgroundColor: 'white', padding: 16, borderRadius: 12, marginBottom: 12, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 4, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  cardSub: { fontSize: 13, color: '#555' },
  thumb: { width: 60, height: 60, borderRadius: 8, marginRight: 12 },
  actionRow: { flexDirection: 'row', marginTop: 10 },
  pickerWrapper: { flex: 1, backgroundColor: '#f8f9fa', borderWidth: 1, borderColor: '#ddd', borderRadius: 8, marginRight: 8, justifyContent: 'center' },
  chatBtn: { backgroundColor: '#0d6efd', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 8 },
  chartTitle: { fontSize: 16, fontWeight: 'bold', marginBottom: 12, textAlign: 'center' },
  searchInput: { backgroundColor: 'white', padding: 12, borderRadius: 8, marginBottom: 12, borderWidth: 1, borderColor: '#ddd' },
  banBtn: { paddingVertical: 8, paddingHorizontal: 12, borderRadius: 6 },
  // Chat Styles
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, backgroundColor: 'white', borderBottomWidth: 1, borderColor: '#ddd' },
  msgBubble: { padding: 12, borderRadius: 16, maxWidth: '80%', marginBottom: 10 },
  msgLeft: { backgroundColor: '#e9ecef', alignSelf: 'flex-start' },
  msgRight: { backgroundColor: '#0d6efd', alignSelf: 'flex-end' },
  chatInputRow: { flexDirection: 'row', padding: 12, backgroundColor: 'white', borderTopWidth: 1, borderColor: '#ddd' },
  chatInput: { flex: 1, backgroundColor: '#f0f2f5', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8 },
  sendBtn: { backgroundColor: '#0d6efd', justifyContent: 'center', paddingHorizontal: 20, borderRadius: 20 },
});