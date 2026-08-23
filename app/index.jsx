import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, Modal, ScrollView, SafeAreaView, Image, ActivityIndicator, KeyboardAvoidingView, Platform, useWindowDimensions } from 'react-native';
import { createClient } from '@supabase/supabase-js';
import { Picker } from '@react-native-picker/picker';
import * as Crypto from 'expo-crypto';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { PieChart, BarChart } from 'react-native-chart-kit';

// ใช้ useWindowDimensions() แทน Dimensions.get() แบบ static เพื่อให้กราฟ/เลย์เอาต์
// ปรับขนาดตามหน้าจอมือถือจริงได้เอง เวลาหมุนจอ หรือเปิดในเครื่องขนาดต่างกัน

// ตั้งค่าการเชื่อมต่อ Supabase
const supabaseUrl = 'https://koqohjplrwzunplfbhvg.supabase.co';
const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtvcW9oanBscnd6dW5wbGZiaHZnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODU1ODU0NjksImV4cCI6MjEwMTE2MTQ2OX0.GqwVXmpxRg4oAbyQWp7m3-aJ2mzOfEsKWoTm3HxCh9I';
const supabase = createClient(supabaseUrl, supabaseAnonKey);

const DEPARTMENTS = [
  'ตึกอายุรกรรม ชั้น 1', 'ตึกอายุรกรรม ชั้น 2', 'ตึกอายุรกรรม ชั้น 3',
  'ตึกศัลยกรรม', 'ห้องฉุกเฉิน (ER)', 'ห้องผ่าตัด (OR)',
  'แผนกผู้ป่วยนอก (OPD)', 'ห้องยา', 'ห้องปฏิบัติการ (Lab)', 'แผนกรังสี (X-Ray)',
];

// รายการ Role ทั้งหมดในระบบ และป้ายชื่อภาษาไทยที่ใช้แสดงผล
// staff = "เจ้าหน้าที่" ทำได้เกือบทุกอย่างเหมือนแอดมิน (รับ/มอบหมายงานซ่อม, ดูสถิติ, โพสต์ข่าว)
// ยกเว้น "แบน/ปลดแบนผู้ใช้" และ "เปลี่ยน role ของผู้ใช้คนอื่น" ซึ่งสงวนไว้ให้ role admin เท่านั้น
const ROLE_LABELS = {
  user: 'ผู้ใช้ทั่วไป',
  reporter: 'ผู้แจ้งข่าว',
  technician: 'ช่างซ่อม',
  staff: 'เจ้าหน้าที่',
  admin: 'แอดมิน',
};
// role ที่เมื่อ login แล้วให้เข้าหน้า AdminDashboard ได้ (แต่สิทธิ์ในหน้าจะถูกจำกัดตาม role จริง)
const ADMIN_PANEL_ROLES = ['admin', 'staff'];

const hashPassword = async (plainText) => {
  return await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, plainText);
};

// ===================== Admin Dashboard Component =====================
function AdminDashboard({ supabase, loggedInUser, handleLogout }) {
  // แอดมิน (role === 'admin') เท่านั้นที่แบน/ปลดแบนผู้ใช้ และเปลี่ยน role คนอื่นได้
  // เจ้าหน้าที่ (role === 'staff') ใช้งานแท็บอื่นๆ ได้เหมือนแอดมินทุกอย่าง แต่ดูผู้ใช้ได้อย่างเดียว แก้ไขไม่ได้
  const isSuperAdmin = loggedInUser?.role === 'admin';
  // responsive: อ่านความกว้างจอจริงของเครื่อง แทนค่าคงที่ตอน import (รองรับหมุนจอ/จอมือถือหลายขนาด)
  const { width: screenWidth } = useWindowDimensions();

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

  // ข่าวสาร (เพิ่ม/แก้ไข/ลบ)
  const [allNews, setAllNews] = useState([]);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [editingNewsId, setEditingNewsId] = useState(null);

  // จัดการงานซ่อม (เพิ่ม/แก้ไข/ลบ)
  const [showAddRepair, setShowAddRepair] = useState(false);
  const [newRepair, setNewRepair] = useState({ department: '', equipment_name: '', description: '' });
  const [editingRepairId, setEditingRepairId] = useState(null);
  const [editRepairForm, setEditRepairForm] = useState({ department: '', equipment_name: '', description: '' });

  const fetchData = async () => {
    setIsLoading(true);
    try {
      const { data: repairsData } = await supabase.from('repairs').select('*, profiles!repairs_user_id_fkey(first_name, last_name, phone, gender)').order('created_at', { ascending: false });
      setAllRepairs(repairsData || []);
      const { data: usersData } = await supabase.from('profiles').select('*').order('created_at', { ascending: false });
      setAllUsers(usersData || []);
      setTechnicians(usersData?.filter(u => u.role === 'technician') || []);
      const { data: newsData } = await supabase.from('news').select('*').order('created_at', { ascending: false });
      setAllNews(newsData || []);
    } catch (error) {
      alert('โหลดข้อมูลผิดพลาด');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [adminTab]);

  const toggleBanUser = async (userId, currentStatus) => {
    // เช็คฝั่งแอปไว้ก่อน (UX เร็ว) แต่ตัวที่กันได้จริงคือฟังก์ชัน admin_set_ban ในฐานข้อมูล (SECURITY DEFINER)
    // ซึ่งเช็คซ้ำอีกชั้นว่าเป็นแอดมินจริง และห้ามแบนตัวเอง แม้จะมีคนยิง API ตรงข้าม anon key ก็ทำไม่ได้
    if (!isSuperAdmin) { alert('เฉพาะแอดมินเท่านั้นที่แบน/ปลดแบนผู้ใช้ได้'); return; }
    if (userId === loggedInUser.id) { alert('ไม่สามารถแบนบัญชีตัวเองได้'); return; }
    const wantBan = currentStatus !== 'banned';
    try {
      const { error } = await supabase.rpc('admin_set_ban', { p_requester_id: loggedInUser.id, p_target_id: userId, p_ban: wantBan });
      if (error) throw error;
      fetchData();
      alert(`อัปเดตสถานะเป็น ${wantBan ? 'banned' : 'active'} แล้ว`);
    } catch (error) { alert('เกิดข้อผิดพลาด: ' + error.message); }
  };

  const updateRole = async (userId, newRole) => {
    // เช่นเดียวกับด้านบน: ตัวที่บังคับใช้จริงคือฟังก์ชัน admin_set_role ในฐานข้อมูล
    if (!isSuperAdmin) { alert('เฉพาะแอดมินเท่านั้นที่เปลี่ยนสิทธิ์ผู้ใช้งานได้'); return; }
    if (userId === loggedInUser.id) { alert('ไม่สามารถเปลี่ยนสิทธิ์ของบัญชีตัวเองได้'); return; }
    try {
      const { error } = await supabase.rpc('admin_set_role', { p_requester_id: loggedInUser.id, p_target_id: userId, p_new_role: newRole });
      if (error) throw error;
      fetchData();
      alert('ปรับเปลี่ยนสิทธิ์ผู้ใช้งานแล้ว');
    } catch (error) { alert('อัปเดตสิทธิ์ล้มเหลว: ' + error.message); }
  };

  const assignTech = async (repairId, techId, originalUserId) => {
    if(!techId) return;
    try {
      await supabase.from('repairs').update({ technician_id: techId, status: 'กำลังซ่อม' }).eq('id', repairId);
      // แจ้งเตือนช่าง และ ผู้ใช้งาน
      await supabase.from('notifications').insert([
        { user_id: techId, message: 'คุณได้รับมอบหมายงานซ่อมใหม่' },
        { user_id: originalUserId, message: 'ใบแจ้งซ่อมของคุณถูกส่งให้ช่างแล้ว' }
      ]);
      fetchData();
      alert('มอบหมายช่างสำเร็จ');
    } catch (error) { alert('มอบหมายงานล้มเหลว'); }
  };

  const updateRepairStatus = async (repairId, newStatus, userId) => {
    try {
      await supabase.from('repairs').update({ status: newStatus }).eq('id', repairId);
      await supabase.from('notifications').insert([{ user_id: userId, message: `สถานะงานซ่อมของคุณเปลี่ยนเป็น: ${newStatus}` }]);
      fetchData();
    } catch (error) { alert('อัปเดตล้มเหลว'); }
  };

  // ===== CRUD ใบแจ้งซ่อม (แอดมินเพิ่ม/แก้ไข/ลบเองได้ นอกเหนือจากที่ผู้ใช้แจ้งเข้ามา) =====
  const createRepair = async () => {
    if (!newRepair.department || !newRepair.equipment_name.trim()) return alert('กรุณาเลือกแผนกและกรอกชื่ออุปกรณ์ให้ครบ');
    try {
      await supabase.from('repairs').insert([{ department: newRepair.department, equipment_name: newRepair.equipment_name.trim(), description: newRepair.description.trim(), status: 'รอดำเนินการ' }]);
      setNewRepair({ department: '', equipment_name: '', description: '' });
      setShowAddRepair(false);
      fetchData();
      alert('เพิ่มใบแจ้งซ่อมสำเร็จ');
    } catch (error) { alert('เพิ่มใบแจ้งซ่อมล้มเหลว: ' + error.message); }
  };

  const startEditRepair = (item) => {
    setEditingRepairId(item.id);
    setEditRepairForm({ department: item.department || '', equipment_name: item.equipment_name || '', description: item.description || '' });
  };
  const cancelEditRepair = () => setEditingRepairId(null);

  const saveEditRepair = async (repairId) => {
    if (!editRepairForm.equipment_name.trim()) return alert('กรุณากรอกชื่ออุปกรณ์');
    try {
      await supabase.from('repairs').update({ department: editRepairForm.department, equipment_name: editRepairForm.equipment_name.trim(), description: editRepairForm.description.trim() }).eq('id', repairId);
      setEditingRepairId(null);
      fetchData();
      alert('บันทึกการแก้ไขสำเร็จ');
    } catch (error) { alert('บันทึกล้มเหลว: ' + error.message); }
  };

  const deleteRepair = async (repairId) => {
    if (!confirm('ยืนยันลบใบแจ้งซ่อมนี้? ข้อมูลจะถูกลบถาวรและกู้คืนไม่ได้')) return;
    try {
      await supabase.from('repairs').delete().eq('id', repairId);
      fetchData();
      alert('ลบใบแจ้งซ่อมสำเร็จ');
    } catch (error) { alert('ลบล้มเหลว: ' + error.message); }
  };

  // ===== CRUD ข่าวสาร =====
  const handlePostNews = async () => {
    if (!newsTitle.trim() || !newsContent.trim()) return alert('กรอกข้อมูลข่าวให้ครบ');
    try {
      if (editingNewsId) {
        await supabase.from('news').update({ title: newsTitle.trim(), content: newsContent.trim() }).eq('id', editingNewsId);
        alert('บันทึกการแก้ไขข่าวสำเร็จ!');
        setEditingNewsId(null);
      } else {
        await supabase.from('news').insert([{ title: newsTitle.trim(), content: newsContent.trim(), author_id: loggedInUser.id }]);
        alert('ประกาศข่าวสารสำเร็จ!');
      }
      setNewsTitle(''); setNewsContent('');
      fetchData();
    } catch (error) { alert('บันทึกข่าวล้มเหลว: ' + error.message); }
  };

  const startEditNews = (item) => {
    setEditingNewsId(item.id);
    setNewsTitle(item.title || '');
    setNewsContent(item.content || '');
  };

  const cancelEditNews = () => {
    setEditingNewsId(null);
    setNewsTitle(''); setNewsContent('');
  };

  const deleteNews = async (newsId) => {
    if (!confirm('ยืนยันลบข่าวนี้?')) return;
    try {
      await supabase.from('news').delete().eq('id', newsId);
      if (editingNewsId === newsId) cancelEditNews();
      fetchData();
      alert('ลบข่าวสำเร็จ');
    } catch (error) { alert('ลบล้มเหลว: ' + error.message); }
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

  // ป้องกันแอปพังถ้า username เป็น null/undefined (บัคเดิม: u.username.includes โดยไม่เช็คก่อน)
  const filteredUsers = allUsers.filter(u =>
    (u.username || '').toLowerCase().includes(searchUser.toLowerCase()) ||
    (u.first_name || '').includes(searchUser)
  );

  // Charts
  const getStatusChartData = () => {
    const pending = allRepairs.filter(r => r.status === 'รอดำเนินการ').length;
    const doing = allRepairs.filter(r => r.status === 'กำลังซ่อม').length;
    const done = allRepairs.filter(r => r.status === 'เสร็จแล้ว').length;
    return [
      { name: 'รอดำเนินการ', count: pending, color: '#94A3B8', legendFontColor: '#343A40', legendFontSize: 13 },
      { name: 'กำลังซ่อม', count: doing, color: '#F59F00', legendFontColor: '#343A40', legendFontSize: 13 },
      { name: 'เสร็จแล้ว', count: done, color: '#2F9E63', legendFontColor: '#343A40', legendFontSize: 13 },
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

  return (
    <SafeAreaView style={adminStyles.container}>
      <View style={adminStyles.header}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={adminStyles.headerTitle} numberOfLines={1}>{isSuperAdmin ? 'ผู้ดูแลระบบ' : 'เจ้าหน้าที่'}: {loggedInUser?.first_name}</Text>
          <Text style={{ fontSize: 13, color: '#6C7280' }} numberOfLines={1}>ระบบจัดการ Enterprise{!isSuperAdmin && ' (สิทธิ์เจ้าหน้าที่)'}</Text>
        </View>
        <TouchableOpacity onPress={handleLogout}>
          <Text style={adminStyles.logoutText}>ออกจากระบบ</Text>
        </TouchableOpacity>
      </View>
      {/* แท็บสไตล์ pill เลื่อนแนวนอนได้ - ใส่ flexGrow:0/flexShrink:0 กันไม่ให้ ScrollView ยืดเต็มพื้นที่แนวตั้ง
          (บัคเดิม: ไม่ใส่ค่านี้ ทำให้บนเว็บ ScrollView ยืดจนเกิดช่องว่างขนาดใหญ่ใต้แท็บ ตามที่เห็นในภาพ) */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={adminStyles.tabRow} contentContainerStyle={adminStyles.tabRowInner}>
        <TouchableOpacity style={[adminStyles.tabBtn, adminTab === 'repairs' && adminStyles.activeTab]} onPress={() => setAdminTab('repairs')}>
          <Text style={adminTab === 'repairs' ? adminStyles.activeText : adminStyles.tabText}>งานซ่อม/แชท</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[adminStyles.tabBtn, adminTab === 'stats' && adminStyles.activeTab]} onPress={() => setAdminTab('stats')}>
          <Text style={adminTab === 'stats' ? adminStyles.activeText : adminStyles.tabText}>สถิติ/รายงาน</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[adminStyles.tabBtn, adminTab === 'users' && adminStyles.activeTab]} onPress={() => setAdminTab('users')}>
          <Text style={adminTab === 'users' ? adminStyles.activeText : adminStyles.tabText}>จัดการผู้ใช้</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[adminStyles.tabBtn, adminTab === 'news' && adminStyles.activeTab]} onPress={() => setAdminTab('news')}>
          <Text style={adminTab === 'news' ? adminStyles.activeText : adminStyles.tabText}>ข่าวสาร</Text>
        </TouchableOpacity>
      </ScrollView>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={100}>
      <ScrollView contentContainerStyle={adminStyles.content} keyboardShouldPersistTaps="handled">
        {isLoading ? <ActivityIndicator size="large" color="#4C6EF5" /> : (
          <>
            {adminTab === 'repairs' && (
              <View>
                <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: showAddRepair ? '#868E96' : '#4C6EF5', marginBottom: 12 }]} onPress={() => setShowAddRepair(!showAddRepair)}>
                  <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>{showAddRepair ? 'ยกเลิก' : '+ เพิ่มใบแจ้งซ่อมใหม่'}</Text>
                </TouchableOpacity>
                {showAddRepair && (
                  <View style={adminStyles.card}>
                    <Text style={[adminStyles.cardTitle, { marginBottom: 10 }]}>เพิ่มใบแจ้งซ่อม (สร้างโดยแอดมิน)</Text>
                    <View style={[adminStyles.pickerWrapper, { marginRight: 0, marginBottom: 10 }]}>
                      <Picker selectedValue={newRepair.department} onValueChange={(val) => setNewRepair({ ...newRepair, department: val })} style={{ height: 40 }}>
                        <Picker.Item label="เลือกแผนก" value="" />
                        {DEPARTMENTS.map((dept) => <Picker.Item key={dept} label={dept} value={dept} />)}
                      </Picker>
                    </View>
                    <TextInput style={adminStyles.searchInput} placeholder="ชื่ออุปกรณ์" value={newRepair.equipment_name} onChangeText={(t) => setNewRepair({ ...newRepair, equipment_name: t })} />
                    <TextInput style={[adminStyles.searchInput, { height: 80, textAlignVertical: 'top' }]} placeholder="รายละเอียดอาการเสีย" multiline value={newRepair.description} onChangeText={(t) => setNewRepair({ ...newRepair, description: t })} />
                    <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#2F9E63' }]} onPress={createRepair}>
                      <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>บันทึกใบแจ้งซ่อม</Text>
                    </TouchableOpacity>
                  </View>
                )}
                {allRepairs.length === 0 && !showAddRepair && <Text style={{ textAlign: 'center', color: '#9AA0AC', marginTop: 20 }}>ยังไม่มีใบแจ้งซ่อมในระบบ</Text>}
                {allRepairs.map((item) => (
                  <View key={item.id} style={adminStyles.card}>
                    {editingRepairId === item.id ? (
                      <View>
                        <View style={[adminStyles.pickerWrapper, { marginRight: 0, marginBottom: 10 }]}>
                          <Picker selectedValue={editRepairForm.department} onValueChange={(val) => setEditRepairForm({ ...editRepairForm, department: val })} style={{ height: 40 }}>
                            <Picker.Item label="เลือกแผนก" value="" />
                            {DEPARTMENTS.map((dept) => <Picker.Item key={dept} label={dept} value={dept} />)}
                          </Picker>
                        </View>
                        <TextInput style={adminStyles.searchInput} placeholder="ชื่ออุปกรณ์" value={editRepairForm.equipment_name} onChangeText={(t) => setEditRepairForm({ ...editRepairForm, equipment_name: t })} />
                        <TextInput style={[adminStyles.searchInput, { height: 80, textAlignVertical: 'top' }]} placeholder="รายละเอียดอาการเสีย" multiline value={editRepairForm.description} onChangeText={(t) => setEditRepairForm({ ...editRepairForm, description: t })} />
                        <View style={{ flexDirection: 'row' }}>
                          <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#2F9E63', flex: 1, marginRight: 8 }]} onPress={() => saveEditRepair(item.id)}>
                            <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>บันทึก</Text>
                          </TouchableOpacity>
                          <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#868E96', flex: 1 }]} onPress={cancelEditRepair}>
                            <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>ยกเลิก</Text>
                          </TouchableOpacity>
                        </View>
                      </View>
                    ) : (
                      <>
                        <View style={{ flexDirection: 'row', marginBottom: 10 }}>
                          {item.image_url && <Image source={{ uri: item.image_url }} style={adminStyles.thumb} resizeMode="cover" />}
                          <View style={{ flex: 1 }}>
                            <Text style={adminStyles.cardTitle}>{item.equipment_name}</Text>
                            <Text style={adminStyles.cardSub}>แผนก: {item.department}</Text>
                            <Text style={adminStyles.cardSub}>ผู้แจ้ง: {item.profiles?.first_name || '(แอดมินเพิ่มเอง)'}</Text>
                            {item.latitude && item.longitude && (
                              <TouchableOpacity onPress={() => alert(`พิกัดละติจูด: ${item.latitude}\nลองจิจูด: ${item.longitude}`)}>
                                <Text style={{ color: '#4C6EF5', marginTop: 4, fontWeight: 'bold' }}>📍 ดูพิกัดบนแผนที่</Text>
                              </TouchableOpacity>
                            )}
                          </View>
                          <View style={{ flexDirection: 'row', alignSelf: 'flex-start' }}>
                            <TouchableOpacity onPress={() => startEditRepair(item)} style={{ padding: 6 }}><Text style={{ color: '#4C6EF5', fontWeight: 'bold' }}>แก้ไข</Text></TouchableOpacity>
                            <TouchableOpacity onPress={() => deleteRepair(item.id)} style={{ padding: 6 }}><Text style={{ color: '#E5484D', fontWeight: 'bold' }}>ลบ</Text></TouchableOpacity>
                          </View>
                        </View>
                        <View style={adminStyles.actionRow}>
                          <View style={adminStyles.pickerWrapper}>
                            <Picker selectedValue={item.status} onValueChange={(val) => updateRepairStatus(item.id, val, item.user_id)} style={{ height: 40 }}>
                              <Picker.Item label="รอดำเนินการ" value="รอดำเนินการ" />
                              <Picker.Item label="กำลังซ่อม" value="กำลังซ่อม" />
                              <Picker.Item label="เสร็จแล้ว" value="เสร็จแล้ว" />
                            </Picker>
                          </View>
                          <TouchableOpacity style={adminStyles.chatBtn} onPress={() => openChat(item.id)}>
                            <Text style={{ color: 'white', fontWeight: 'bold' }}>💬 แชท</Text>
                          </TouchableOpacity>
                        </View>
                        <View style={[adminStyles.pickerWrapper, { marginTop: 10 }]}>
                          <Picker selectedValue={item.technician_id || ""} onValueChange={(val) => assignTech(item.id, val, item.user_id)} style={{ height: 40 }}>
                            <Picker.Item label="-- มอบหมายงานให้ช่าง --" value="" />
                            {technicians.map(t => <Picker.Item key={t.id} label={`ช่าง: ${t.first_name}`} value={t.id} />)}
                          </Picker>
                        </View>
                      </>
                    )}
                  </View>
                ))}
              </View>
            )}
            {adminTab === 'stats' && (
              <View>
                <View style={adminStyles.card}>
                  <Text style={adminStyles.chartTitle}>สถานะงานซ่อม (ทั้งหมด)</Text>
                  <PieChart data={getStatusChartData()} width={screenWidth - 60} height={200} chartConfig={{ color: () => `black` }} accessor={"count"} backgroundColor={"transparent"} paddingLeft={"15"} center={[10, 0]} absolute />
                </View>
                <View style={adminStyles.card}>
                  <Text style={adminStyles.chartTitle}>ยอดแจ้งซ่อมรายเดือน (ปีนี้)</Text>
                  <BarChart data={getMonthlyChartData()} width={screenWidth - 60} height={220} yAxisLabel="" chartConfig={{ backgroundColor: '#fff', backgroundGradientFrom: '#fff', backgroundGradientTo: '#fff', decimalPlaces: 0, color: (opacity = 1) => `rgba(13, 110, 253, ${opacity})`, labelColor: () => `#343A40`, barPercentage: 0.5 }} style={{ marginVertical: 8, borderRadius: 16 }} verticalLabelRotation={30} />
                </View>
                <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#4C6EF5', marginTop: 10 }]} onPress={() => alert('กำลังสร้างไฟล์ Export PDF/Excel...')}>
                  <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>ส่งออกรายงานสถิติ (Export Report)</Text>
                </TouchableOpacity>
              </View>
            )}
            {adminTab === 'users' && (
              <View>
                {!isSuperAdmin && (
                  <View style={[adminStyles.card, { backgroundColor: '#FFF4D6', borderWidth: 1, borderColor: '#FFE8A8' }]}>
                    <Text style={{ color: '#6B4E00', fontSize: 13 }}>คุณกำลังดูในสิทธิ์ "เจ้าหน้าที่" สามารถดูรายชื่อผู้ใช้งานได้ แต่การแบน/ปลดแบน และเปลี่ยนสิทธิ์ (role) จะทำได้เฉพาะแอดมินเท่านั้น</Text>
                  </View>
                )}
                <TextInput style={adminStyles.searchInput} placeholder="ค้นหาชื่อ หรือ Username..." value={searchUser} onChangeText={setSearchUser} />
                {filteredUsers.map(u => {
                  const isSelf = u.id === loggedInUser.id;
                  return (
                    <View key={u.id} style={adminStyles.card}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <View style={{ flex: 1 }}>
                          <Text style={adminStyles.cardTitle}>{u.first_name} {u.last_name} {isSelf && '(คุณ)'}</Text>
                          <Text style={[adminStyles.cardSub, { color: u.account_status === 'banned' ? 'red' : 'green', fontWeight: 'bold' }]}>สถานะ: {u.account_status === 'banned' ? 'ถูกระงับบัญชี' : 'ปกติ'}</Text>

                          {isSuperAdmin ? (
                            <View style={[adminStyles.pickerWrapper, { marginTop: 8, marginBottom: 8, marginRight: 10 }]}>
                              <Picker enabled={!isSelf} selectedValue={u.role} onValueChange={(val) => updateRole(u.id, val)} style={{ height: 40 }}>
                                <Picker.Item label="ผู้ใช้ทั่วไป" value="user" />
                                <Picker.Item label="ผู้แจ้งข่าว" value="reporter" />
                                <Picker.Item label="ช่างซ่อม" value="technician" />
                                <Picker.Item label="เจ้าหน้าที่" value="staff" />
                                <Picker.Item label="แอดมิน" value="admin" />
                              </Picker>
                            </View>
                          ) : (
                            <Text style={[adminStyles.cardSub, { marginTop: 4, marginBottom: 8 }]}>สิทธิ์: {ROLE_LABELS[u.role] || u.role}</Text>
                          )}
                        </View>
                        {isSuperAdmin && (
                          <TouchableOpacity
                            disabled={isSelf}
                            style={[adminStyles.banBtn, { backgroundColor: u.account_status === 'banned' ? '#2F9E63' : '#E5484D', opacity: isSelf ? 0.4 : 1 }]}
                            onPress={() => toggleBanUser(u.id, u.account_status)}
                          >
                            <Text style={{ color: 'white', fontWeight: 'bold' }}>{u.account_status === 'banned' ? 'ปลดแบน' : 'แบนผู้ใช้'}</Text>
                          </TouchableOpacity>
                        )}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
            {adminTab === 'news' && (
              <View>
                <View style={adminStyles.card}>
                  <Text style={adminStyles.chartTitle}>{editingNewsId ? 'แก้ไขข่าวสาร' : 'เพิ่มประกาศข่าวสาร'}</Text>
                  <TextInput style={adminStyles.searchInput} placeholder="หัวข้อข่าวสาร" value={newsTitle} onChangeText={setNewsTitle} />
                  <TextInput style={[adminStyles.searchInput, { height: 100, textAlignVertical: 'top' }]} placeholder="เนื้อหาประกาศ" multiline value={newsContent} onChangeText={setNewsContent} />
                  <View style={{ flexDirection: 'row' }}>
                    <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#2F9E63', flex: 1, marginRight: editingNewsId ? 8 : 0 }]} onPress={handlePostNews}>
                      <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>{editingNewsId ? 'บันทึกการแก้ไข' : 'ประกาศข่าว'}</Text>
                    </TouchableOpacity>
                    {editingNewsId && (
                      <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#868E96', flex: 1 }]} onPress={cancelEditNews}>
                        <Text style={{ color: 'white', fontWeight: 'bold', textAlign: 'center' }}>ยกเลิก</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
                <Text style={[adminStyles.chartTitle, { textAlign: 'left', marginTop: 4 }]}>ข่าวสารทั้งหมด</Text>
                {allNews.length === 0 && <Text style={{ textAlign: 'center', color: '#9AA0AC', marginTop: 12 }}>ยังไม่มีข่าวสาร</Text>}
                {allNews.map(n => (
                  <View key={n.id} style={adminStyles.card}>
                    <Text style={adminStyles.cardTitle}>{n.title}</Text>
                    <Text style={[adminStyles.cardSub, { marginTop: 6, marginBottom: 10 }]}>{n.content}</Text>
                    <View style={{ flexDirection: 'row' }}>
                      <TouchableOpacity onPress={() => startEditNews(n)} style={{ padding: 6, marginRight: 4 }}><Text style={{ color: '#4C6EF5', fontWeight: 'bold' }}>แก้ไข</Text></TouchableOpacity>
                      <TouchableOpacity onPress={() => deleteNews(n.id)} style={{ padding: 6 }}><Text style={{ color: '#E5484D', fontWeight: 'bold' }}>ลบ</Text></TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </>
        )}
      </ScrollView>
      </KeyboardAvoidingView>
      {/* Modal แชทของ Admin คงเดิม */}
      <Modal visible={isChatOpen} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F8F9FC' }}>
          <View style={adminStyles.chatHeader}>
            <TouchableOpacity onPress={() => setIsChatOpen(false)}><Text style={{ color: '#4C6EF5', fontSize: 16 }}>ปิด</Text></TouchableOpacity>
            <Text style={{ fontSize: 16, fontWeight: 'bold' }}>สนทนากับผู้แจ้งซ่อม</Text>
            <TouchableOpacity onPress={() => fetchMessages(chatRepairId)}><Text style={{ color: '#4C6EF5', fontSize: 16 }}>รีเฟรช</Text></TouchableOpacity>
          </View>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              {chatMessages.map(msg => {
                const isMe = msg.sender_id === loggedInUser.id;
                return (
                  <View key={msg.id} style={[adminStyles.msgBubble, isMe ? adminStyles.msgRight : adminStyles.msgLeft]}>
                    {!isMe && <Text style={{ fontSize: 10, color: '#6C7280', marginBottom: 2 }}>{msg.profiles?.first_name}</Text>}
                    <Text style={{ color: isMe ? 'white' : 'black' }}>{msg.message}</Text>
                  </View>
                );
              })}
            </ScrollView>
            <View style={adminStyles.chatInputRow}>
              <TextInput style={adminStyles.chatInput} placeholder="พิมพ์ข้อความ..." value={newMessage} onChangeText={setNewMessage} />
              <TouchableOpacity style={adminStyles.sendBtn} onPress={sendMessage}><Text style={{ color: 'white' }}>ส่ง</Text></TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// ===================== Tech Dashboard Component (หน้าช่างซ่อม) =====================
function TechDashboard({ supabase, loggedInUser, handleLogout }) {
  const [myTasks, setMyTasks] = useState([]);
  const [usedParts, setUsedParts] = useState({});
  const [completionImages, setCompletionImages] = useState({});
  const [isSavingTask, setIsSavingTask] = useState({});

  const fetchTasks = async () => {
    const { data } = await supabase.from('repairs').select('*').eq('technician_id', loggedInUser.id).order('created_at', { ascending: false });
    setMyTasks(data || []);
  };

  useEffect(() => { fetchTasks(); }, []);

  const updateTask = async (taskId, newStatus, userId) => {
    await supabase.from('repairs').update({ status: newStatus }).eq('id', taskId);
    await supabase.from('notifications').insert([{ user_id: userId, message: `ช่างซ่อมเปลี่ยนสถานะงานของคุณเป็น: ${newStatus}` }]);
    fetchTasks();
    alert(`อัปเดตงานเป็น ${newStatus} แล้ว`);
  };

  // เลือกรูปภาพหลังซ่อมเสร็จ (ไม่บังคับ)
  const pickCompletionImage = async (taskId) => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') return alert('ต้องอนุญาตให้เข้าถึงรูปภาพก่อนครับ');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.5 });
    if (!result.canceled) setCompletionImages({ ...completionImages, [taskId]: result.assets[0].uri });
  };

  const uploadCompletionImage = async (uri) => {
    const rawExt = (uri.split('.').pop() || 'jpg').split('?')[0].toLowerCase();
    const fileExt = /^(jpg|jpeg|png|webp|heic)$/.test(rawExt) ? rawExt : 'jpg';
    const fileName = `completed_${Date.now()}_${Math.floor(Math.random() * 10000)}.${fileExt}`;
    const response = await fetch(uri);
    const arrayBuffer = await response.arrayBuffer();
    const { error: uploadError } = await supabase.storage
      .from('repair-images')
      .upload(fileName, arrayBuffer, { contentType: `image/${fileExt === 'jpg' ? 'jpeg' : fileExt}`, upsert: false });
    if (uploadError) throw uploadError;
    const { data } = supabase.storage.from('repair-images').getPublicUrl(fileName);
    return data.publicUrl;
  };

  // บันทึกปิดงาน: ระบุอะไหล่ที่เบิก และ/หรือ แนบรูปหลังซ่อมเสร็จ (ทั้งสองอย่างไม่บังคับต้องมีครบ อย่างน้อย 1 อย่าง)
  const saveParts = async (taskId) => {
    const partsText = (usedParts[taskId] || '').trim();
    const imageUri = completionImages[taskId];
    if (!partsText && !imageUri) return alert('กรุณาระบุรายการอะไหล่ หรือแนบรูปภาพอย่างน้อย 1 อย่าง');
    setIsSavingTask({ ...isSavingTask, [taskId]: true });
    try {
      const updatePayload = {};
      if (partsText) updatePayload.used_parts = partsText;
      if (imageUri) updatePayload.completed_image_url = await uploadCompletionImage(imageUri);
      await supabase.from('repairs').update(updatePayload).eq('id', taskId);
      alert('บันทึกข้อมูลปิดงานสำเร็จ');
      setCompletionImages({ ...completionImages, [taskId]: null });
      fetchTasks();
    } catch (error) { alert('เกิดข้อผิดพลาด: ' + error.message); }
    finally { setIsSavingTask({ ...isSavingTask, [taskId]: false }); }
  };

  return (
    <SafeAreaView style={adminStyles.container}>
      <View style={adminStyles.header}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={adminStyles.headerTitle} numberOfLines={1}>หน้าช่างซ่อม: {loggedInUser?.first_name}</Text>
          <Text style={{ fontSize: 13, color: '#6C7280' }} numberOfLines={1}>ระบบจัดการงานซ่อม</Text>
        </View>
        <TouchableOpacity onPress={handleLogout}><Text style={adminStyles.logoutText}>ออกจากระบบ</Text></TouchableOpacity>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
      <ScrollView contentContainerStyle={adminStyles.content} keyboardShouldPersistTaps="handled">
        {myTasks.length === 0 ? <Text style={{ textAlign: 'center', marginTop: 20 }}>ยังไม่มีงานที่ได้รับมอบหมาย</Text> : null}
        {myTasks.map(task => (
          <View key={task.id} style={adminStyles.card}>
            {task.image_url && <Image source={{ uri: task.image_url }} style={{ width: '100%', height: 160, borderRadius: 14, marginBottom: 10, backgroundColor: '#ECEEF3' }} resizeMode="cover" />}
            <Text style={adminStyles.cardTitle}>{task.equipment_name}</Text>
            <Text style={adminStyles.cardSub}>สถานที่: {task.department}</Text>
            <Text style={adminStyles.cardSub}>อาการ: {task.description}</Text>
            <Text style={[adminStyles.cardSub, { fontWeight: 'bold', color: '#F59F00' }]}>สถานะ: {task.status}</Text>
            
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 15 }}>
              <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#F59F00', flex: 1, marginRight: 5 }]} onPress={() => updateTask(task.id, 'กำลังซ่อม', task.user_id)}>
                <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>เริ่มซ่อม</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#2F9E63', flex: 1, marginLeft: 5 }]} onPress={() => updateTask(task.id, 'เสร็จแล้ว', task.user_id)}>
                <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>ซ่อมเสร็จ</Text>
              </TouchableOpacity>
            </View>

            {task.status === 'เสร็จแล้ว' && !task.used_parts && !task.completed_image_url && (
              <View style={{ marginTop: 15, padding: 10, backgroundColor: '#F8F9FC', borderRadius: 8 }}>
                <Text style={[adminStyles.cardSub, { marginBottom: 6 }]}>ระบุรายการเบิกอะไหล่ / แนบรูปหลังซ่อม (ไม่บังคับต้องมีครบ)</Text>
                <TextInput style={adminStyles.searchInput} placeholder="เช่น หลอดไฟ 2 หลอด" value={usedParts[task.id] || ''} onChangeText={(text) => setUsedParts({...usedParts, [task.id]: text})} />
                <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#F8F9FC', borderWidth: 1, borderColor: '#4C6EF5', marginBottom: 8 }]} onPress={() => pickCompletionImage(task.id)}>
                  <Text style={{ color: '#4C6EF5', textAlign: 'center', fontWeight: 'bold' }}>{completionImages[task.id] ? '📷 เปลี่ยนรูปภาพ' : '📷 แนบรูปหลังซ่อมเสร็จ (ถ้ามี)'}</Text>
                </TouchableOpacity>
                {completionImages[task.id] && <Image source={{ uri: completionImages[task.id] }} style={{ width: '100%', height: 150, borderRadius: 12, marginBottom: 8 }} resizeMode="cover" />}
                <TouchableOpacity style={[adminStyles.banBtn, { backgroundColor: '#4C6EF5' }]} onPress={() => saveParts(task.id)} disabled={!!isSavingTask[task.id]}>
                  {isSavingTask[task.id] ? <ActivityIndicator color="white" /> : <Text style={{ color: 'white', textAlign: 'center', fontWeight: 'bold' }}>บันทึกเข้าคลัง</Text>}
                </TouchableOpacity>
              </View>
            )}
            {task.used_parts && <Text style={{ marginTop: 10, color: '#6C7280' }}>⚙️ อะไหล่ที่เบิกใช้: {task.used_parts}</Text>}
            {task.completed_image_url && (
              <View style={{ marginTop: 10 }}>
                <Text style={{ color: '#6C7280', marginBottom: 6 }}>📷 รูปหลังซ่อมเสร็จ:</Text>
                <Image source={{ uri: task.completed_image_url }} style={{ width: '100%', height: 160, borderRadius: 14 }} resizeMode="cover" />
              </View>
            )}
            {task.rating && <Text style={{ marginTop: 5, color: '#2F9E63', fontWeight: 'bold' }}>⭐ เรทติ้งจากผู้ใช้: {task.rating}/5</Text>}
          </View>
        ))}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// ===================== User Dashboard Component =====================
function UserDashboard({ supabase, loggedInUser, handleLogout }) {
  const [userTab, setUserTab] = useState('news'); // news | report | my_repairs | profile
  const [repDepartment, setRepDepartment] = useState('');
  const [repEquipment, setRepEquipment] = useState('');
  const [repDescription, setRepDescription] = useState('');
  const [repImageUri, setRepImageUri] = useState(null);
  const [location, setLocation] = useState(null);
  const [isSubmittingRepair, setIsSubmittingRepair] = useState(false);
  
  const [newsList, setNewsList] = useState([]);
  const [myRepairs, setMyRepairs] = useState([]);
  const [myNotifications, setMyNotifications] = useState([]);
  const [isLoadingRepairs, setIsLoadingRepairs] = useState(false);

  // Profile Edit
  const [editPhone, setEditPhone] = useState(loggedInUser?.phone || '');
  
  // Rating State
  const [ratingInput, setRatingInput] = useState({});
  const [feedbackInput, setFeedbackInput] = useState({});

  const fetchData = async () => {
    setIsLoadingRepairs(true);
    const { data: nData } = await supabase.from('news').select('*').order('created_at', { ascending: false });
    setNewsList(nData || []);
    
    if (loggedInUser) {
      const { data: rData } = await supabase.from('repairs').select('*').eq('user_id', loggedInUser.id).order('created_at', { ascending: false });
      setMyRepairs(rData || []);
      const { data: notifData } = await supabase.from('notifications').select('*').eq('user_id', loggedInUser.id).order('created_at', { ascending: false });
      setMyNotifications(notifData || []);
    }
    setIsLoadingRepairs(false);
  };

  useEffect(() => { fetchData(); }, [userTab]);

  const handlePickImage = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (permission.status !== 'granted') return alert('ต้องอนุญาตให้เข้าถึงรูปภาพก่อนครับ');
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ImagePicker.MediaTypeOptions.Images, quality: 0.5 });
    if (!result.canceled) setRepImageUri(result.assets[0].uri);
  };

  const handleGetLocation = async () => {
    let { status } = await Location.requestForegroundPermissionsAsync();
    if (status !== 'granted') return alert('กรุณาอนุญาตให้เข้าถึงตำแหน่ง GPS');
    let loc = await Location.getCurrentPositionAsync({});
    setLocation({ lat: loc.coords.latitude, lng: loc.coords.longitude });
    alert('📍 ปักหมุดตำแหน่งโรงพยาบาลสำเร็จ!');
  };

  const uploadRepairImage = async (uri) => {
    // บัคเดิม: fetch(uri).blob() บน Expo/React Native มักได้ blob ที่ขนาด 0 ไบต์หรือไฟล์เสีย
    // ทำให้รูปที่อัปโหลดไม่ขึ้น (เก็บ URL ไว้แต่ไฟล์จริงว่างเปล่า/พัง)
    // แก้โดยอ่านไฟล์เป็น arrayBuffer แล้วส่งให้ Supabase Storage โดยตรง ซึ่งเสถียรกว่าบนมือถือ
    const rawExt = (uri.split('.').pop() || 'jpg').split('?')[0].toLowerCase();
    const fileExt = /^(jpg|jpeg|png|webp|heic)$/.test(rawExt) ? rawExt : 'jpg';
    const fileName = `repair_${Date.now()}_${Math.floor(Math.random() * 10000)}.${fileExt}`;

    const response = await fetch(uri);
    const arrayBuffer = await response.arrayBuffer();

    const { error: uploadError } = await supabase.storage
      .from('repair-images')
      .upload(fileName, arrayBuffer, { contentType: `image/${fileExt === 'jpg' ? 'jpeg' : fileExt}`, upsert: false });
    if (uploadError) throw uploadError;

    const { data } = supabase.storage.from('repair-images').getPublicUrl(fileName);
    return data.publicUrl;
  };

  const handleSubmitRepair = async () => {
    if (!repDepartment || !repEquipment) return alert('กรุณาเลือกแผนกและกรอกชื่ออุปกรณ์ให้ครบถ้วน');
    setIsSubmittingRepair(true);
    try {
      let imageUrl = null;
      if (repImageUri) imageUrl = await uploadRepairImage(repImageUri);
      await supabase.from('repairs').insert([{
        user_id: loggedInUser.id, department: repDepartment, equipment_name: repEquipment, description: repDescription, image_url: imageUrl, latitude: location?.lat, longitude: location?.lng, status: 'รอดำเนินการ'
      }]);
      alert('ส่งเรื่องแจ้งซ่อมพร้อมพิกัดสำเร็จแล้วครับ');
      setRepDepartment(''); setRepEquipment(''); setRepDescription(''); setRepImageUri(null); setLocation(null);
      setUserTab('my_repairs');
    } catch (error) { alert('เกิดข้อผิดพลาด: ' + error.message); } 
    finally { setIsSubmittingRepair(false); }
  };

  const submitRating = async (repairId) => {
    const rate = ratingInput[repairId];
    if (!rate || rate < 1 || rate > 5) return alert('กรุณาให้คะแนน 1-5 ดาว');
    try {
      await supabase.from('repairs').update({ rating: parseInt(rate), feedback: feedbackInput[repairId] }).eq('id', repairId);
      alert('ขอบคุณสำหรับการประเมินครับ');
      fetchData();
    } catch (error) { alert('บันทึกประเมินล้มเหลว'); }
  };

  const updateProfile = async () => {
    try {
      await supabase.from('profiles').update({ phone: editPhone }).eq('id', loggedInUser.id);
      alert('อัปเดตข้อมูลส่วนตัวสำเร็จ');
    } catch (error) { alert('อัปเดตล้มเหลว'); }
  };

  const statusColor = (status) => {
    if (status === 'เสร็จแล้ว') return '#2F9E63';
    if (status === 'กำลังซ่อม') return '#F59F00';
    return '#94A3B8';
  };

  // แชทกับช่าง/แอดมินเกี่ยวกับใบแจ้งซ่อมแต่ละใบ
  const [isChatOpen, setIsChatOpen] = useState(false);
  const [chatRepairId, setChatRepairId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');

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

  const pendingCount = myRepairs.filter(r => r.status === 'รอดำเนินการ').length;
  const doingCount = myRepairs.filter(r => r.status === 'กำลังซ่อม').length;
  const doneCount = myRepairs.filter(r => r.status === 'เสร็จแล้ว').length;

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.dashboardHeader}>
        <View style={{ flex: 1, marginRight: 10 }}>
          <Text style={styles.dashboardHello} numberOfLines={1}>สวัสดีครับ {loggedInUser?.first_name}</Text>
          <Text style={styles.dashboardSub} numberOfLines={1}>ระบบแจ้งซ่อมอุปกรณ์</Text>
        </View>
        <TouchableOpacity onPress={handleLogout}><Text style={styles.logoutText}>ออกจากระบบ</Text></TouchableOpacity>
      </View>

      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tabButton, userTab === 'news' && styles.tabButtonActive]} onPress={() => setUserTab('news')}>
          <Text style={[styles.tabText, userTab === 'news' && styles.tabTextActive]}>หน้าแรก</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, userTab === 'report' && styles.tabButtonActive]} onPress={() => setUserTab('report')}>
          <Text style={[styles.tabText, userTab === 'report' && styles.tabTextActive]}>แจ้งซ่อม</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, userTab === 'my_repairs' && styles.tabButtonActive]} onPress={() => setUserTab('my_repairs')}>
          <Text style={[styles.tabText, userTab === 'my_repairs' && styles.tabTextActive]}>งานของฉัน</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tabButton, userTab === 'profile' && styles.tabButtonActive]} onPress={() => setUserTab('profile')}>
          <Text style={[styles.tabText, userTab === 'profile' && styles.tabTextActive]}>โปรไฟล์</Text>
        </TouchableOpacity>
      </View>

      {userTab === 'news' && (
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', marginBottom: 20 }}>
            <View style={[styles.statCard, { backgroundColor: '#F1F3FF' }]}>
              <Text style={[styles.statNumber, { color: '#94A3B8' }]}>{pendingCount}</Text>
              <Text style={styles.statLabel}>รอดำเนินการ</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#FFF6E5' }]}>
              <Text style={[styles.statNumber, { color: '#F59F00' }]}>{doingCount}</Text>
              <Text style={styles.statLabel}>กำลังซ่อม</Text>
            </View>
            <View style={[styles.statCard, { backgroundColor: '#EAFBF1' }]}>
              <Text style={[styles.statNumber, { color: '#2F9E63' }]}>{doneCount}</Text>
              <Text style={styles.statLabel}>เสร็จแล้ว</Text>
            </View>
          </View>
          <Text style={styles.sectionTitle}>🔔 การแจ้งเตือนล่าสุด</Text>
          {myNotifications.length === 0 && <Text style={{ color: '#9AA0AC', marginBottom: 8 }}>ยังไม่มีการแจ้งเตือน</Text>}
          {myNotifications.slice(0, 3).map(n => (
            <View key={n.id} style={{ backgroundColor: '#FFF4D6', padding: 10, borderRadius: 8, marginBottom: 8 }}>
              <Text style={{ color: '#8A6D1D' }}>{n.message}</Text>
            </View>
          ))}
          <Text style={[styles.sectionTitle, { marginTop: 20 }]}>📰 ข่าวสารประชาสัมพันธ์</Text>
          {newsList.length === 0 && <Text style={{ color: '#9AA0AC' }}>ยังไม่มีข่าวสาร</Text>}
          {newsList.map(n => (
            <View key={n.id} style={styles.card}>
              <Text style={{ fontSize: 16, fontWeight: 'bold' }}>{n.title}</Text>
              <Text style={{ color: '#6C7280', marginTop: 8 }}>{n.content}</Text>
            </View>
          ))}
        </ScrollView>
      )}

      {userTab === 'report' && (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>แผนก / สถานที่</Text>
            <View style={styles.pickerContainer}>
              <Picker selectedValue={repDepartment} onValueChange={setRepDepartment} style={styles.picker}>
                <Picker.Item label="เลือกแผนก" value="" color="#A0A6B1" />
                {DEPARTMENTS.map((dept) => <Picker.Item key={dept} label={dept} value={dept} />)}
              </Picker>
            </View>
            <Text style={styles.sectionTitle}>ชื่ออุปกรณ์</Text>
            <TextInput style={styles.input} placeholder="เช่น เครื่องวัดความดัน, เตียงผู้ป่วย" value={repEquipment} onChangeText={setRepEquipment} />
            <Text style={styles.sectionTitle}>รายละเอียดอาการเสีย</Text>
            <TextInput style={[styles.input, { height: 100, textAlignVertical: 'top', paddingTop: 12 }]} placeholder="อธิบายอาการที่พบ" value={repDescription} onChangeText={setRepDescription} multiline />
            
            <TouchableOpacity style={[styles.primaryButton, { backgroundColor: '#F8F9FC', borderWidth: 1, borderColor: '#4C6EF5', marginTop: 0 }]} onPress={handleGetLocation}>
              <Text style={[styles.buttonText, { color: '#4C6EF5' }]}>{location ? '📍 ปักหมุดสำเร็จ' : '📍 แนบพิกัดตำแหน่ง (GPS)'}</Text>
            </TouchableOpacity>

            <Text style={styles.sectionTitle}>รูปภาพอุปกรณ์ (ถ้ามี)</Text>
            <TouchableOpacity style={styles.imagePickerButton} onPress={handlePickImage}>
              <Text style={styles.imagePickerText}>{repImageUri ? 'เปลี่ยนรูปภาพ' : 'เลือกรูปภาพ'}</Text>
            </TouchableOpacity>
            {repImageUri && <Image source={{ uri: repImageUri }} style={styles.previewImage} resizeMode="cover" />}
            
            <TouchableOpacity style={styles.primaryButton} onPress={handleSubmitRepair} disabled={isSubmittingRepair}>
              {isSubmittingRepair ? <ActivityIndicator color="white" /> : <Text style={styles.buttonText}>ส่งเรื่องแจ้งซ่อม</Text>}
            </TouchableOpacity>
          </View>
        </ScrollView>
        </KeyboardAvoidingView>
      )}

      {userTab === 'my_repairs' && (
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false}>
          {isLoadingRepairs ? <ActivityIndicator size="large" color="#4C6EF5" style={{ marginTop: 40 }} /> : myRepairs.length === 0 ? <Text style={styles.emptyText}>ยังไม่มีรายการแจ้งซ่อม</Text> : (
            myRepairs.map((item) => (
              <View key={item.id} style={styles.repairCard}>
                {item.image_url && <Image source={{ uri: item.image_url }} style={styles.repairThumb} resizeMode="cover" />}
                <View style={{ flex: 1 }}>
                  <Text style={styles.repairEquipment}>{item.equipment_name}</Text>
                  <Text style={styles.repairDept}>{item.department}</Text>
                  {item.description ? <Text style={styles.repairDesc}>{item.description}</Text> : null}
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
                    <View style={[styles.statusBadge, { backgroundColor: statusColor(item.status) }]}><Text style={styles.statusText}>{item.status}</Text></View>
                    <TouchableOpacity style={styles.chatLinkBtn} onPress={() => openChat(item.id)}>
                      <Text style={styles.chatLinkText}>💬 แชทกับช่าง/แอดมิน</Text>
                    </TouchableOpacity>
                  </View>
                  {item.used_parts ? <Text style={{ marginTop: 8, color: '#6C7280', fontSize: 13 }}>⚙️ อะไหล่ที่เบิกใช้: {item.used_parts}</Text> : null}
                  {item.completed_image_url && (
                    <Image source={{ uri: item.completed_image_url }} style={{ width: '100%', height: 140, borderRadius: 12, marginTop: 8 }} resizeMode="cover" />
                  )}

                  {/* Rating System */}
                  {item.status === 'เสร็จแล้ว' && !item.rating && (
                    <View style={{ marginTop: 10, padding: 10, backgroundColor: '#F8F9FC', borderRadius: 8, borderWidth: 1, borderColor: '#ECEEF3' }}>
                      <Text style={{ fontWeight: 'bold', marginBottom: 5 }}>แบบประเมินความพึงพอใจ</Text>
                      <TextInput style={[styles.input, { height: 40, marginBottom: 5 }]} placeholder="คะแนน 1-5 ดาว" keyboardType="numeric" value={ratingInput[item.id] || ''} onChangeText={(text) => setRatingInput({...ratingInput, [item.id]: text})} />
                      <TextInput style={[styles.input, { height: 40, marginBottom: 5 }]} placeholder="ข้อเสนอแนะเพิ่มเติม" value={feedbackInput[item.id] || ''} onChangeText={(text) => setFeedbackInput({...feedbackInput, [item.id]: text})} />
                      <TouchableOpacity style={[styles.primaryButton, { height: 40, marginTop: 0, backgroundColor: '#2F9E63' }]} onPress={() => submitRating(item.id)}>
                        <Text style={[styles.buttonText, { fontSize: 14 }]}>ส่งแบบประเมิน</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                  {item.rating && <Text style={{ color: '#F59F00', marginTop: 10, fontWeight: 'bold' }}>⭐ ประเมินผลงาน: {item.rating} ดาว</Text>}
                </View>
              </View>
            ))
          )}
        </ScrollView>
      )}

      {userTab === 'profile' && (
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>จัดการข้อมูลส่วนตัว</Text>
            <Text style={{ marginBottom: 5, color: '#6C7280' }}>เบอร์โทรศัพท์ติดต่อ</Text>
            <TextInput style={styles.input} value={editPhone} onChangeText={setEditPhone} keyboardType="numeric" maxLength={10} />
            <TouchableOpacity style={styles.primaryButton} onPress={updateProfile}>
              <Text style={styles.buttonText}>บันทึกการแก้ไข</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
        </KeyboardAvoidingView>
      )}

      {/* แชทเรื่องใบแจ้งซ่อม */}
      <Modal visible={isChatOpen} animationType="slide">
        <SafeAreaView style={{ flex: 1, backgroundColor: '#F8F9FC' }}>
          <View style={adminStyles.chatHeader}>
            <TouchableOpacity onPress={() => setIsChatOpen(false)}><Text style={{ color: '#4C6EF5', fontSize: 16 }}>ปิด</Text></TouchableOpacity>
            <Text style={{ fontSize: 16, fontWeight: 'bold' }}>แชทเกี่ยวกับใบแจ้งซ่อม</Text>
            <TouchableOpacity onPress={() => fetchMessages(chatRepairId)}><Text style={{ color: '#4C6EF5', fontSize: 16 }}>รีเฟรช</Text></TouchableOpacity>
          </View>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={90}>
            <ScrollView contentContainerStyle={{ padding: 16 }}>
              {chatMessages.length === 0 && <Text style={{ textAlign: 'center', color: '#9AA0AC', marginTop: 20 }}>ยังไม่มีข้อความ ลองทักทายช่าง/แอดมินได้เลย</Text>}
              {chatMessages.map(msg => {
                const isMe = msg.sender_id === loggedInUser.id;
                return (
                  <View key={msg.id} style={[adminStyles.msgBubble, isMe ? adminStyles.msgRight : adminStyles.msgLeft]}>
                    {!isMe && <Text style={{ fontSize: 10, color: '#6C7280', marginBottom: 2 }}>{msg.profiles?.first_name}</Text>}
                    <Text style={{ color: isMe ? 'white' : 'black' }}>{msg.message}</Text>
                  </View>
                );
              })}
            </ScrollView>
            <View style={adminStyles.chatInputRow}>
              <TextInput style={adminStyles.chatInput} placeholder="พิมพ์ข้อความ..." value={newMessage} onChangeText={setNewMessage} />
              <TouchableOpacity style={adminStyles.sendBtn} onPress={sendMessage}><Text style={{ color: 'white' }}>ส่ง</Text></TouchableOpacity>
            </View>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

// ===================== Main App Component =====================
export default function App() {
  const [isPdpaAccepted, setIsPdpaAccepted] = useState(false);
  const [currentScreen, setCurrentScreen] = useState('login');
  const [loggedInUser, setLoggedInUser] = useState(null);
  
  const [regUsername, setRegUsername] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [prefix, setPrefix] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [gender, setGender] = useState('');
  const [phone, setPhone] = useState('');
  const [petName, setPetName] = useState('');

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [forgotUsername, setForgotUsername] = useState('');
  const [forgotPetName, setForgotPetName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [isResetStep, setIsResetStep] = useState(false);
  const [resetUserId, setResetUserId] = useState('');

  const handleRegister = async () => {
    if (!regUsername || !regPassword || !firstName || !lastName || !phone || !prefix || !gender || !petName) { alert('กรุณากรอกข้อมูลและเลือกตัวเลือกให้ครบถ้วน'); return; }
    const thaiRegex = /[ก-๙]/;
    if (thaiRegex.test(regUsername)) { alert('ชื่อผู้ใช้งาน (Username) ห้ามมีภาษาไทยครับ'); return; }
    if (thaiRegex.test(regPassword) || regPassword.length < 6) { alert('รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร และห้ามมีภาษาไทยครับ'); return; }
    if (phone.length < 10) { alert('เบอร์โทรศัพท์ต้องมี 10 หลักครับ'); return; }

    try {
      const { data: existing } = await supabase.from('profiles').select('id').eq('username', regUsername).maybeSingle();
      if (existing) { alert('ชื่อผู้ใช้งานนี้มีคนใช้แล้วครับ ลองชื่ออื่น'); return; }
      const passwordHash = await hashPassword(regPassword);
      const { error: profileError } = await supabase.from('profiles').insert([{ username: regUsername, password_hash: passwordHash, prefix: prefix, first_name: firstName, last_name: lastName, gender: gender, phone: phone, pet_name: petName, role: 'user' }]);
      if (profileError) throw profileError;
      alert('สมัครสมาชิกสำเร็จ! กรุณาเข้าสู่ระบบ');
      setCurrentScreen('login');
    } catch (error) { alert('เกิดข้อผิดพลาด: ' + error.message); }
  };

  const handleLogin = async () => {
    if (!username || !password) { alert('กรุณากรอกชื่อผู้ใช้งานและรหัสผ่าน'); return; }
    try {
      const passwordHash = await hashPassword(password);
      const { data, error } = await supabase.from('profiles').select('id, username, role, first_name, last_name, phone, account_status').eq('username', username).eq('password_hash', passwordHash).maybeSingle();
      if (error || !data) { alert('เข้าสู่ระบบล้มเหลว: รหัสผ่านหรือชื่อผู้ใช้ไม่ถูกต้อง'); return; }
      
      if (data.account_status === 'banned') {
        alert('บัญชีถูกระงับการใช้งาน กรุณาติดต่อผู้ดูแลระบบ');
        return;
      }

      setLoggedInUser(data);
      
      // การจัดการสิทธิ์หลังบ้าน
      // admin และ staff (เจ้าหน้าที่) ใช้หน้า AdminDashboard ร่วมกัน แต่ staff จะถูกจำกัดสิทธิ์บางส่วนภายในหน้านั้น
      if (ADMIN_PANEL_ROLES.includes(data.role)) { setCurrentScreen('admin_dashboard'); }
      else if (data.role === 'technician') { setCurrentScreen('tech_dashboard'); }
      else { setCurrentScreen('user_dashboard'); } // User หรือ Reporter เข้าระบบหน้าเดียวกัน
    } catch (error) { alert('เข้าสู่ระบบล้มเหลว: รหัสผ่านหรือชื่อผู้ใช้ไม่ถูกต้อง'); }
  };

  const handleLogout = () => { setLoggedInUser(null); setUsername(''); setPassword(''); setCurrentScreen('login'); };

  const handleCheckSecurity = async () => {
    if (!forgotUsername || !forgotPetName) { alert('กรุณากรอกชื่อผู้ใช้งานและชื่อสัตว์เลี้ยงให้ครบถ้วน'); return; }
    try {
      const { data, error } = await supabase.from('profiles').select('id').eq('username', forgotUsername).eq('pet_name', forgotPetName).single();
      if (error || !data) { alert('ชื่อผู้ใช้งาน หรือ ชื่อสัตว์เลี้ยงไม่ถูกต้องครับ'); } else {
        setResetUserId(data.id); alert('ยืนยันตัวตนสำเร็จ! กรุณาตั้งรหัสผ่านใหม่'); setIsResetStep(true);
      }
    } catch (error) { alert('ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง'); }
  };

  const handleResetPassword = async () => {
    const thaiRegex = /[ก-๙]/;
    if (!newPassword || newPassword.length < 6 || thaiRegex.test(newPassword)) { alert('รหัสผ่านต้องยาวอย่างน้อย 6 ตัวอักษร และห้ามมีภาษาไทยครับ'); return; }
    try {
      const passwordHash = await hashPassword(newPassword);
      const { error } = await supabase.from('profiles').update({ password_hash: passwordHash }).eq('id', resetUserId);
      if (error) throw error;
      alert('เปลี่ยนรหัสผ่านสำเร็จแล้ว! นำรหัสผ่านใหม่ไปเข้าสู่ระบบได้เลยครับ');
      setForgotUsername(''); setForgotPetName(''); setNewPassword(''); setResetUserId(''); setIsResetStep(false); setCurrentScreen('login');
    } catch (error) { alert('เกิดข้อผิดพลาดในการตั้งรหัสผ่าน: ' + error.message); }
  };

  if (!isPdpaAccepted) {
    return (
      <View style={styles.container}>
        <Modal transparent={true} visible={true} animationType="slide">
          <View style={styles.modalBackground}>
            <View style={styles.modalContainer}>
              <Text style={styles.modalTitle}>นโยบายความเป็นส่วนตัว (PDPA)</Text>
              <ScrollView style={styles.modalScroll}>
                <Text style={styles.modalText}>แอปพลิเคชันนี้มีการเก็บข้อมูลส่วนบุคคลของคุณ เช่น ชื่อ เบอร์โทรศัพท์ และข้อมูลการใช้งาน เพื่อนำไปใช้เป็นสถิติและพัฒนาระบบแจ้งซ่อมอุปกรณ์ในโรงพยาบาล กรุณากดยอมรับเงื่อนไขเพื่อเข้าใช้งานระบบ</Text>
              </ScrollView>
              <TouchableOpacity style={styles.acceptButton} onPress={() => setIsPdpaAccepted(true)}>
                <Text style={styles.buttonText}>ยอมรับเงื่อนไข</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </View>
    );
  }

  if (currentScreen === 'admin_dashboard') return <AdminDashboard supabase={supabase} loggedInUser={loggedInUser} handleLogout={handleLogout} />;
  if (currentScreen === 'tech_dashboard') return <TechDashboard supabase={supabase} loggedInUser={loggedInUser} handleLogout={handleLogout} />;
  if (currentScreen === 'user_dashboard') return <UserDashboard supabase={supabase} loggedInUser={loggedInUser} handleLogout={handleLogout} />;

  if (currentScreen === 'register') {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}>
        <ScrollView contentContainerStyle={styles.scrollContainer} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.headerTitle}>สมัครสมาชิก</Text>
            <Text style={styles.subTitle}>กรอกข้อมูลเพื่อสร้างบัญชีผู้ใช้ใหม่</Text>
            <TextInput style={styles.input} placeholder="ชื่อผู้ใช้งาน (ห้ามภาษาไทย)" value={regUsername} onChangeText={setRegUsername} autoCapitalize="none" />
            <TextInput style={styles.input} placeholder="รหัสผ่าน (6 ตัวขึ้นไป ห้ามภาษาไทย)" secureTextEntry={true} value={regPassword} onChangeText={setRegPassword} autoCapitalize="none" />
            <View style={styles.row}>
              <View style={[styles.pickerContainer, { flex: 1, marginRight: 8 }]}>
                <Picker selectedValue={prefix} onValueChange={(itemValue) => setPrefix(itemValue)} style={styles.picker}>
                  <Picker.Item label="คำนำหน้า" value="" color="#A0A6B1" />
                  <Picker.Item label="นาย" value="นาย" /><Picker.Item label="นาง" value="นาง" /><Picker.Item label="นางสาว" value="นางสาว" />
                </Picker>
              </View>
              <View style={[styles.pickerContainer, { flex: 1, marginLeft: 8 }]}>
                <Picker selectedValue={gender} onValueChange={(itemValue) => setGender(itemValue)} style={styles.picker}>
                  <Picker.Item label="ระบุเพศ" value="" color="#A0A6B1" />
                  <Picker.Item label="ชาย" value="ชาย" /><Picker.Item label="หญิง" value="หญิง" /><Picker.Item label="อื่นๆ" value="อื่นๆ" />
                </Picker>
              </View>
            </View>
            <View style={styles.row}>
              <TextInput style={[styles.input, { flex: 1, marginRight: 8 }]} placeholder="ชื่อจริง" value={firstName} onChangeText={setFirstName} />
              <TextInput style={[styles.input, { flex: 1, marginLeft: 8 }]} placeholder="นามสกุล" value={lastName} onChangeText={setLastName} />
            </View>
            <TextInput style={styles.input} placeholder="เบอร์โทรศัพท์ (10 หลัก)" keyboardType="numeric" maxLength={10} value={phone} onChangeText={(text) => setPhone(text.replace(/[^0-9]/g, ''))} />
            <TextInput style={styles.input} placeholder="ชื่อสัตว์เลี้ยงตัวแรกของคุณ?" value={petName} onChangeText={setPetName} />
            <TouchableOpacity style={styles.primaryButton} onPress={handleRegister}><Text style={styles.buttonText}>ยืนยันการสมัครสมาชิก</Text></TouchableOpacity>
            <TouchableOpacity style={styles.linkButton} onPress={() => setCurrentScreen('login')}><Text style={styles.linkText}>มีบัญชีอยู่แล้ว? กลับไปเข้าสู่ระบบ</Text></TouchableOpacity>
          </View>
        </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  if (currentScreen === 'forgot_password') {
    return (
      <SafeAreaView style={styles.container}>
        <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'center' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}>
          <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            <View style={styles.card}>
              <Text style={styles.headerTitle}>ลืมรหัสผ่าน</Text>
              <Text style={styles.subTitle}>ตอบคำถามรักษาความปลอดภัยเพื่อรีเซ็ต</Text>
              {!isResetStep ? (
                <>
                  <TextInput style={styles.input} placeholder="ชื่อผู้ใช้งาน (Username)" value={forgotUsername} onChangeText={setForgotUsername} autoCapitalize="none" />
                  <TextInput style={styles.input} placeholder="ชื่อสัตว์เลี้ยงตัวแรกของคุณ?" value={forgotPetName} onChangeText={setForgotPetName} />
                  <TouchableOpacity style={styles.primaryButton} onPress={handleCheckSecurity}><Text style={styles.buttonText}>ตรวจสอบข้อมูล</Text></TouchableOpacity>
                </>
              ) : (
                <>
                  <TextInput style={styles.input} placeholder="รหัสผ่านใหม่ (6 ตัวขึ้นไป)" secureTextEntry={true} value={newPassword} onChangeText={setNewPassword} autoCapitalize="none" />
                  <TouchableOpacity style={[styles.primaryButton, { backgroundColor: '#2F9E63' }]} onPress={handleResetPassword}><Text style={styles.buttonText}>บันทึกรหัสผ่านใหม่</Text></TouchableOpacity>
                </>
              )}
              <TouchableOpacity style={styles.linkButton} onPress={() => { setCurrentScreen('login'); setIsResetStep(false); }}><Text style={styles.linkText}>กลับไปหน้าเข้าสู่ระบบ</Text></TouchableOpacity>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <KeyboardAvoidingView style={{ flex: 1, justifyContent: 'center' }} behavior={Platform.OS === 'ios' ? 'padding' : undefined} keyboardVerticalOffset={Platform.OS === 'ios' ? 40 : 0}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.card}>
            <Text style={styles.headerTitle}>ระบบแจ้งซ่อมอุปกรณ์</Text>
            <Text style={styles.subTitle}>โรงพยาบาล (Hospital Repair)</Text>
            <TextInput style={styles.input} placeholder="ชื่อผู้ใช้งาน (Username)" value={username} onChangeText={setUsername} autoCapitalize="none" />
            <TextInput style={styles.input} placeholder="รหัสผ่าน (Password)" secureTextEntry={true} value={password} onChangeText={setPassword} autoCapitalize="none" />
            <TouchableOpacity style={styles.primaryButton} onPress={handleLogin}><Text style={styles.buttonText}>เข้าสู่ระบบ</Text></TouchableOpacity>
            <TouchableOpacity style={{ marginTop: 12, alignItems: 'flex-end' }} onPress={() => setCurrentScreen('forgot_password')}><Text style={{ color: '#6C7280', fontSize: 14 }}>ลืมรหัสผ่าน?</Text></TouchableOpacity>
            <TouchableOpacity style={styles.linkButton} onPress={() => setCurrentScreen('register')}><Text style={styles.linkText}>ยังไม่มีบัญชี? สมัครสมาชิก</Text></TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

// CSS สำหรับ Admin Dashboard (คงเดิมตามฉบับของคุณ)
const adminStyles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FB' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 18, backgroundColor: '#ffffff', borderBottomWidth: 1, borderColor: '#ECEEF3' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1F2430' },
  logoutText: { color: '#E5484D', fontWeight: '600', fontSize: 14 },
  // แท็บสไตล์ pill นุ่มๆ อยู่ในแคปซูลสีเทาอ่อน แท็บที่เลือกจะเป็นสีขาว+เงาลอย
  tabRow: { flexGrow: 0, flexShrink: 0, backgroundColor: '#ffffff', borderBottomWidth: 1, borderColor: '#ECEEF3' },
  tabRowInner: { flexDirection: 'row', paddingHorizontal: 16, paddingVertical: 10, gap: 8 },
  tabBtn: { minWidth: 88, paddingVertical: 10, paddingHorizontal: 16, alignItems: 'center', borderRadius: 999, backgroundColor: 'transparent' },
  activeTab: { backgroundColor: '#EEF1FF' },
  tabText: { color: '#868E96', fontSize: 14, fontWeight: '500' },
  activeText: { color: '#4C6EF5', fontWeight: '700', fontSize: 14 },
  content: { padding: 16, paddingBottom: 32, width: '100%', maxWidth: 900, alignSelf: 'center' },
  card: { backgroundColor: '#ffffff', padding: 18, borderRadius: 18, marginBottom: 14, shadowColor: '#1F2430', shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.05, shadowRadius: 14, elevation: 2 },
  cardTitle: { fontSize: 16, fontWeight: '700', marginBottom: 4, color: '#1F2430' },
  cardSub: { fontSize: 13, color: '#575D68' },
  thumb: { width: 60, height: 60, borderRadius: 14, marginRight: 12, backgroundColor: '#ECEEF3' },
  actionRow: { flexDirection: 'row', marginTop: 10 },
  pickerWrapper: { flex: 1, backgroundColor: '#F8F9FC', borderWidth: 1, borderColor: '#ECEEF3', borderRadius: 12, marginRight: 8, justifyContent: 'center' },
  chatBtn: { backgroundColor: '#4C6EF5', paddingHorizontal: 16, justifyContent: 'center', borderRadius: 12 },
  chartTitle: { fontSize: 16, fontWeight: '700', marginBottom: 12, textAlign: 'center', color: '#1F2430' },
  searchInput: { backgroundColor: '#ffffff', padding: 12, borderRadius: 12, marginBottom: 12, borderWidth: 1, borderColor: '#ECEEF3' },
  banBtn: { paddingVertical: 9, paddingHorizontal: 14, borderRadius: 10 },
  chatHeader: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, backgroundColor: '#ffffff', borderBottomWidth: 1, borderColor: '#ECEEF3' },
  msgBubble: { padding: 12, borderRadius: 18, maxWidth: '80%', marginBottom: 10 },
  msgLeft: { backgroundColor: '#F1F2F6', alignSelf: 'flex-start' },
  msgRight: { backgroundColor: '#4C6EF5', alignSelf: 'flex-end' },
  chatInputRow: { flexDirection: 'row', padding: 12, backgroundColor: '#ffffff', borderTopWidth: 1, borderColor: '#ECEEF3' },
  chatInput: { flex: 1, backgroundColor: '#F4F6FB', borderRadius: 22, paddingHorizontal: 16, paddingVertical: 10, marginRight: 8 },
  sendBtn: { backgroundColor: '#4C6EF5', justifyContent: 'center', paddingHorizontal: 20, borderRadius: 22 },
});

// CSS สำหรับหน้าล็อกอินและผู้ใช้งาน (คงเดิม)
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F6FB', justifyContent: 'center' },
  scrollContainer: { padding: 20, flexGrow: 1, width: '100%', maxWidth: 700, alignSelf: 'center' },
  card: { backgroundColor: '#ffffff', padding: 26, borderRadius: 22, shadowColor: '#1F2430', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.08, shadowRadius: 20, elevation: 5, marginHorizontal: 20, width: '100%', maxWidth: 600, alignSelf: 'center' },
  headerTitle: { fontSize: 24, fontWeight: '700', textAlign: 'center', color: '#1F2430', marginBottom: 4 },
  subTitle: { fontSize: 15, textAlign: 'center', color: '#6C7280', marginBottom: 26 },
  sectionTitle: { fontSize: 14, fontWeight: '700', color: '#3C4149', marginTop: 8, marginBottom: 8 },
  statCard: { flex: 1, borderRadius: 16, paddingVertical: 16, alignItems: 'center', marginHorizontal: 4 },
  statNumber: { fontSize: 22, fontWeight: '800' },
  statLabel: { fontSize: 12, color: '#6C7280', marginTop: 4, fontWeight: '600' },
  input: { height: 50, backgroundColor: '#F8F9FC', borderColor: '#ECEEF3', borderWidth: 1, borderRadius: 14, marginBottom: 16, paddingHorizontal: 16, fontSize: 15, color: '#1F2430' },
  pickerContainer: { height: 50, backgroundColor: '#F8F9FC', borderColor: '#ECEEF3', borderWidth: 1, borderRadius: 14, marginBottom: 16, justifyContent: 'center' },
  picker: { height: 50, width: '100%' },
  row: { flexDirection: 'row', justifyContent: 'space-between' },
  primaryButton: { backgroundColor: '#4C6EF5', height: 50, borderRadius: 14, justifyContent: 'center', alignItems: 'center', marginTop: 8 },
  buttonText: { color: 'white', fontSize: 16, fontWeight: '700' },
  linkButton: { marginTop: 16, alignItems: 'center', padding: 10 },
  linkText: { color: '#4C6EF5', fontSize: 15, fontWeight: '700' },
  modalBackground: { flex: 1, backgroundColor: 'rgba(31,36,48,0.5)', justifyContent: 'center', padding: 20 },
  modalContainer: { backgroundColor: '#ffffff', borderRadius: 22, padding: 24, maxHeight: '80%' },
  modalTitle: { fontSize: 20, fontWeight: '700', marginBottom: 16, textAlign: 'center', color: '#1F2430' },
  modalScroll: { marginBottom: 20 },
  modalText: { fontSize: 15, lineHeight: 24, color: '#3C4149' },
  acceptButton: { backgroundColor: '#2F9E63', height: 50, borderRadius: 14, justifyContent: 'center', alignItems: 'center' },
  dashboardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 20, paddingTop: 18, paddingBottom: 14, backgroundColor: '#ffffff', borderBottomWidth: 1, borderBottomColor: '#ECEEF3' },
  dashboardHello: { fontSize: 18, fontWeight: '700', color: '#1F2430' },
  dashboardSub: { fontSize: 13, color: '#6C7280', marginTop: 2 },
  logoutText: { color: '#E5484D', fontSize: 14, fontWeight: '600' },
  // แท็บสไตล์ pill นุ่มๆ เหมือนหน้าแอดมิน ให้ดูเป็นระบบเดียวกัน
  tabRow: { flexGrow: 0, flexShrink: 0, backgroundColor: '#ffffff', paddingHorizontal: 16, paddingVertical: 10, gap: 8, flexDirection: 'row', borderBottomWidth: 1, borderColor: '#ECEEF3' },
  tabButton: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: 999 },
  tabButtonActive: { backgroundColor: '#EEF1FF' },
  tabText: { fontSize: 14, color: '#868E96', fontWeight: '500' },
  tabTextActive: { color: '#4C6EF5', fontWeight: '700' },
  imagePickerButton: { backgroundColor: '#F8F9FC', borderColor: '#4C6EF5', borderWidth: 1, borderStyle: 'dashed', borderRadius: 14, height: 46, justifyContent: 'center', alignItems: 'center', marginBottom: 12 },
  imagePickerText: { color: '#4C6EF5', fontWeight: '700' },
  previewImage: { width: '100%', height: 180, borderRadius: 16, marginBottom: 16 },
  emptyText: { textAlign: 'center', color: '#9AA0AC', marginTop: 40, fontSize: 15 },
  repairCard: { flexDirection: 'row', backgroundColor: '#ffffff', borderRadius: 18, padding: 16, marginBottom: 12, shadowColor: '#1F2430', shadowOffset: { width: 0, height: 3 }, shadowOpacity: 0.05, shadowRadius: 12, elevation: 2 },
  repairThumb: { width: 64, height: 64, borderRadius: 14, marginRight: 12, backgroundColor: '#ECEEF3' },
  repairEquipment: { fontSize: 16, fontWeight: '700', color: '#1F2430' },
  repairDept: { fontSize: 13, color: '#6C7280', marginTop: 2 },
  repairDesc: { fontSize: 13, color: '#3C4149', marginTop: 4 },
  statusBadge: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5, borderRadius: 999 },
  statusText: { color: 'white', fontSize: 12, fontWeight: '700' },
  chatLinkBtn: { marginLeft: 10 },
  chatLinkText: { color: '#4C6EF5', fontSize: 12, fontWeight: '700' },
});